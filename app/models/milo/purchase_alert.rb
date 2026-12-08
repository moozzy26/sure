class Milo::PurchaseAlert
  def self.accounts(user)
    user.family.accounts.writable_by(user).visible.manual.where(accountable_type: %w[Depository CreditCard])
  end

  def self.source(user)
    "milo_phone_#{user.id}"
  end

  def self.record(user, secret, payload)
    entry = user.with_lock do
      connection = user.preferences["purchase_phone"]
      return :unauthorized unless user.active? && !user.guest? && user.preview_features_enabled? && connection &&
        ActiveSupport::SecurityUtils.secure_compare(connection.fetch("digest"), Digest::SHA256.hexdigest(secret))

      account = accounts(user).find_by(id: connection["account_id"])
      return :unprocessable_entity unless account && account.currency == payload[:currency]
      return :unprocessable_entity unless payload[:event_id].to_s.match?(/\A[a-f0-9]{64}\z/) &&
        payload[:amount].to_s.match?(/\A\d{1,10}(?:\.\d{1,2})?\z/) && BigDecimal(payload[:amount].to_s).positive?
      date = Date.iso8601(payload[:date].to_s)
      return :unprocessable_entity unless date.between?(Date.new(2000), Date.tomorrow)
      account.with_lock do
        scope = account.entries.where(source: source(user), external_id: payload[:event_id])
        return :ok if scope.exists?
        scope.create!(entryable_type: "Transaction", entryable_attributes: {}, name: "Card purchase",
          date: date, currency: account.currency, amount: payload[:amount]).tap(&:lock_saved_attributes!)
      end
    end
    entry.sync_account_later
    :created
  rescue Date::Error, ActiveRecord::RecordInvalid
    :unprocessable_entity
  end
end
