class Milo::PurchaseAlert
  def self.accounts(user)
    user.family.accounts.writable_by(user).visible.manual.where(accountable_type: %w[Depository CreditCard])
  end

  def self.source(user)
    "milo_phone_#{user.id}"
  end

  def self.record(user, secret, payload)
    entry = user.with_lock do
      digest = Digest::SHA256.hexdigest(secret)
      connection = user.preferences.fetch("purchase_phones", {}).values.find do |phone|
        ActiveSupport::SecurityUtils.secure_compare(phone.fetch("digest"), digest)
      end
      return :unauthorized unless user.active? && !user.guest? && user.preview_features_enabled? && connection

      account = accounts(user).find_by(id: connection["account_id"])
      return :unprocessable_entity unless account && account.currency == payload[:currency]
      return :unprocessable_entity unless payload[:event_id].to_s.match?(/\A[a-f0-9]{64}\z/) &&
        payload[:amount].to_s.match?(/\A\d{1,10}(?:\.\d{1,2})?\z/) && BigDecimal(payload[:amount].to_s).positive?
      date = Date.iso8601(payload[:date].to_s)
      return :unprocessable_entity unless date.between?(Date.new(2000), Date.tomorrow)
      kind = payload.fetch(:kind, "purchase")
      return :unprocessable_entity unless %w[purchase withdrawal interac_in interac_out].include?(kind)
      return :unprocessable_entity if kind.start_with?("interac_") && (account.currency != "CAD" || !account.depository?)
      amount = BigDecimal(payload[:amount].to_s)
      amount = -amount if kind == "interac_in"
      account.with_lock do
        scope = account.entries.where(source: source(user))
        ids = [ payload[:event_id] ]
        ids << payload[:recovery_id] if payload[:recovery_id].to_s.match?(/\A[a-f0-9]{64}\z/)
        return :ok if scope.exists?(external_id: ids)
        if payload[:manual] == true && account.entries.exists?(date: date, amount: amount, currency: account.currency, entryable_type: "Transaction")
          return :conflict
        end

        identity = { source: source(user), external_id: payload[:event_id] }
        if kind == "withdrawal"
          record_withdrawal(user, account, amount, date, identity)
          next
        end

        name = kind == "purchase" ? purchase_name(payload[:merchant]) : "Interac e-Transfer"
        account.entries.create!(**identity, entryable_type: "Transaction", entryable_attributes: {}, name: name,
          date: date, currency: account.currency, amount: amount).tap(&:lock_saved_attributes!)
      end
    end
    entry&.sync_account_later
    :created
  rescue Date::Error, ActiveRecord::RecordInvalid
    :unprocessable_entity
  end

  def self.purchase_name(merchant)
    name = merchant.to_s.strip
    return "Card purchase" unless name.match?(/\A[\p{L}\p{M}\p{N} .&'’()-]{2,64}\z/) && name.match?(/\p{L}/)
    return "Card purchase" if name.match?(/\p{N}{4}|https?|www\.|\b(?:otp|pin|code|card|balance)\b|رمز|بطاقة|رصيد/i)

    name
  end

  def self.record_withdrawal(user, account, amount, date, identity)
    # A shared account owned by another member must never receive someone's cash.
    wallets = accounts(user).where(owner: user, currency: account.currency, accountable_type: "Depository")
      .where.not(id: account.id).includes(:accountable).select { |candidate| candidate.accountable.subtype == "cash" }
    label = "Cash on hand (#{account.currency})"
    wallet = wallets.one? ? wallets.first : wallets.find { |candidate| candidate.name == label }
    wallet ||= user.family.accounts.create_and_sync({
      name: label, owner: user, currency: account.currency, balance: 0,
      accountable_type: "Depository", accountable_attributes: { subtype: "cash" }
    }, skip_initial_sync: true)
    transfer = Transfer::Creator.new(family: user.family, source_account_id: account.id,
      destination_account_id: wallet.id, amount: amount, date: date).create
    transfer.outflow_transaction.entry.update!(**identity, name: "Cash withdrawal")
  end

  private_class_method :record_withdrawal, :purchase_name
end
