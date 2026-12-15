class PurchaseInboxesController < ApplicationController
  before_action :require_preview_features!, :require_non_guest!
  before_action :load_inbox

  def show
  end

  def connect
    account = @accounts.find(params.require(:account_id))
    secret = SecureRandom.hex(24)
    Current.user.with_locked_preferences do |prefs|
      phones = prefs["purchase_phones"] ||= {}
      phones[SecureRandom.uuid] = { "account_id" => account.id, "digest" => Digest::SHA256.hexdigest(secret) }
    end
    @code = "#{Current.user.id}.#{secret}"
    @connected = @accounts.where(id: connected_ids)
    render :show
  end

  def disconnect
    Current.user.with_locked_preferences { |prefs| prefs.delete("purchase_phones") }
    redirect_to purchase_inbox_path, status: :see_other
  end

  private
    def connected_ids
      Current.user.preferences.fetch("purchase_phones", {}).values.pluck("account_id")
    end

    def load_inbox
      response.headers["Cache-Control"] = "no-store"
      @accounts = Milo::PurchaseAlert.accounts(Current.user).order(:name)
      @connected = @accounts.where(id: connected_ids)
      @entries = Entry.includes(:account).where(account_id: @accounts.reorder(nil).select(:id), source: Milo::PurchaseAlert.source(Current.user)).order(created_at: :desc).limit(50)
    end
end
