class Milo::Daybook
  class Invalid < StandardError; end
  AREAS = %w[farm gig personal].freeze
  KINDS = %w[income expense receivable payable].freeze

  def initialize(user, day, account_id)
    @user = user
    @day = Date.iso8601(day.to_s)
    raise Invalid unless @day.between?(Date.new(2000), Date.tomorrow)
    @accounts = Milo::PurchaseAlert.accounts(user).order(:name)
    @account = account_id.present? ? @accounts.find(account_id) : @accounts.first
  end

  def summary
    data = { accounts: @accounts.map { |a| a.slice(:id, :name, :currency) } }
    return data unless @account

    scope = Entry.where(account_id: @accounts.reorder(nil).where(currency: @account.currency).select(:id),
      currency: @account.currency, date: @day.beginning_of_month..@day, excluded: false,
      entryable_type: "Transaction", entryable_id: Transaction.where.not(kind: Transaction::BUDGET_EXCLUDED_KINDS).select(:id))
      .excluding_pending.excluding_split_parents
    rows = scope.reverse_chronological.map do |entry|
      { id: entry.id, name: entry.name, date: entry.date, account: entry.account_id,
        area: AREAS.find { |area| entry.source == source(area) } || "other",
        cents: (-entry.amount * 100).round.to_i, href: Rails.application.routes.url_helpers.transaction_path(entry) }
    end
    book = @user.preferences.fetch("daybook", {})
    data.merge(account: @account.id, target: book.dig("targets", target_key) || 0,
      rows: rows, credit: outstanding(book))
  end

  def save!(payload)
    raise Invalid unless @account && payload[:account_id] == @account.id
    posted = []
    @user.with_locked_preferences do |prefs|
      book = prefs["daybook"] ||= {}
      if payload.key?(:target)
        (book["targets"] ||= {})[target_key] = cents!(payload[:target], allow_zero: true)
        next
      end

      batch = payload[:batch].to_s
      raise Invalid unless batch.match?(/\A[0-9a-f-]{36}\z/)
      rows = payload[:rows]
      raise Invalid unless rows.is_a?(Array) && rows.size.between?(1, 50)
      batches = book["batches"] ||= {}
      fingerprint = Digest::SHA256.hexdigest(JSON.generate([ @day.iso8601, @account.id, rows.map { |r| r.to_h.sort } ]))
      if batches.key?(batch)
        raise Milo::Store::Conflict unless batches[batch] == fingerprint
        next
      end
      batches[batch] = fingerprint
      @account = @accounts.find(@account.id)
      @account.with_lock do
        rows.each_with_index do |row, index|
          key = "#{batch}-#{index}"
          credit = book["credit"] ||= {}
          next if credit.key?(key) || @account.entries.exists?(external_id: key, source: AREAS.map { |a| source(a) })
          amount = cents!(row[:cents])
          if row[:settle].present?
            debt = outstanding(book, settling: true).find { |item| item["id"] == row[:settle] && item["account"] == @account.id }
            raise Invalid unless debt && amount <= debt["remaining"]
            area, name = debt.values_at("area", "name")
            kind = debt["kind"] == "receivable" ? "income" : "expense"
          else
            area, kind = row.values_at(:area, :kind)
            name = row[:name].to_s.strip
            raise Invalid unless AREAS.include?(area) && KINDS.include?(kind) && name.length.between?(1, 160)
          end
          if %w[receivable payable].include?(kind)
            credit[key] = { "id" => key, "account" => @account.id, "area" => area, "kind" => kind,
              "name" => name, "date" => @day.iso8601, "cents" => amount, "payments" => [] }
            next
          end
          entry = @account.entries.create!(source: source(area), external_id: key, name: name,
            date: @day, currency: @account.currency, entryable_type: "Transaction", entryable_attributes: {},
            amount: BigDecimal(amount.to_s) / (kind == "income" ? -100 : 100))
          entry.lock_saved_attributes!
          credit.fetch(row[:settle])["payments"] << entry.id if row[:settle].present?
          posted << entry
        end
      end
    end
    posted.first&.sync_account_later
  end

  private
    def source(area)
      "milo_#{area}_#{@user.id}"
    end

    def target_key
      "#{@account.currency}-#{@day.strftime('%Y-%m')}"
    end

    def cents!(value, allow_zero: false)
      raise Invalid unless value.is_a?(Integer) && value.between?(allow_zero ? 0 : 1, 1_000_000_000_000)
      value
    end

    def outstanding(book, settling: false)
      accounts = @accounts.reorder(nil).where(currency: @account.currency).ids
      debts = book.fetch("credit", {}).values.select { |d| accounts.include?(d["account"]) && d["date"] <= @day.iso8601 }
      payments = Entry.where(id: debts.flat_map { |d| d["payments"] }, account_id: accounts, currency: @account.currency)
      payments = payments.where(date: ..@day) unless settling
      payments = payments.index_by(&:id)
      debts.filter_map do |debt|
        paid = debt["payments"].sum do |id|
          payment = payments[id]
          next 0 unless payment && payment.account_id == debt["account"]
          next 0 unless payment.amount.negative? == (debt["kind"] == "receivable")
          (payment.amount.abs * 100).round.to_i
        end
        remaining = debt["cents"] - paid
        debt.except("payments").merge("remaining" => remaining) if remaining.positive?
      end
    end
end
