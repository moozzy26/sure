require "digest"

class Milo::TransactionCopy
  def self.accounts(user)
    user.family.accounts.writable_by(user).visible.manual.where(accountable_type: "Depository")
  end

  def initialize(user, account_id)
    @user = user
    @account = self.class.accounts(user).find(account_id)
  end

  def call
    created = 0
    skipped = 0
    @user.with_lock do
      data = Milo::Store.new(@user).read.fetch(:data)
      Milo::Document.validate!(data)
      raise Milo::Document::Invalid unless data["currency"] == @account.currency
      @account.with_lock do
        data["entries"].each do |record|
          external_id = Digest::SHA256.hexdigest("#{@user.id}:#{record.fetch('id')}")
          if @account.entries.exists?(source: "milo", external_id: external_id)
            skipped += 1
            next
          end
          amount = BigDecimal(record.fetch("cents").to_s) / 100
          entry = @account.entries.create!(
            name: record["note"].presence || record.fetch("category"),
            date: record.fetch("date"), amount: record["type"] == "income" ? -amount : amount,
            currency: data.fetch("currency"), notes: record.fetch("note"),
            source: "milo", external_id: external_id,
            entryable_type: "Transaction", entryable_attributes: {}
          )
          entry.lock_saved_attributes!
          created += 1
        end
      end
    end
    @account.sync_later if created.positive?
    { created: created, skipped: skipped }
  end
end
