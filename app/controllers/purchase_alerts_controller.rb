class PurchaseAlertsController < ActionController::API
  rate_limit to: 90, within: 1.minute, with: -> { head :too_many_requests }

  def create
    match = /\ABearer ([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.([a-f0-9]{48})\z/.match(request.authorization.to_s)
    user = User.find_by(id: match[1]) if match
    return head :unauthorized unless user
    head Milo::PurchaseAlert.record(user, match[2], params.permit(:amount, :currency, :date, :event_id, :kind, :merchant, :manual, :recovery_id))
  end
end
