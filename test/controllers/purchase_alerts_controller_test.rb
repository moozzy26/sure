require "test_helper"

class PurchaseAlertsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:family_admin)
    @user.with_locked_preferences { |prefs| prefs["preview_features_enabled"] = true }
    sign_in @user
    @account = accounts(:depository)
    post connect_purchase_inbox_path, params: { account_id: @account.id }
    assert_response :success
    assert_equal "no-store", response.headers["Cache-Control"]
    @auth = { "Authorization" => "Bearer #{css_select('code').last.text}" }
    @purchase = { amount: "48.50", currency: @account.currency, date: Date.current.iso8601, event_id: "a" * 64 }
  end

  test "posts one outflow and shows it in the inbox even on replay" do
    assert_difference -> { @account.entries.count }, 1 do
      2.times { post "/purchase_alerts", headers: @auth, params: @purchase, as: :json }
    end
    assert_response :success
    assert_equal BigDecimal("48.5"), @account.entries.find_by!(external_id: @purchase[:event_id]).amount
    get purchase_inbox_path
    assert_select "strong", /48.5/
  end

  test "a session cookie alone cannot submit an alert" do
    assert_no_difference -> { Entry.count } do
      post "/purchase_alerts", params: @purchase, as: :json
      assert_response :unauthorized
    end
  end

  test "cannot pair a different household or a provider-synced account" do
    other = families(:empty).accounts.create!(name: "Other household", accountable: Depository.new, currency: "USD", balance: 0)
    [ other, accounts(:connected) ].each do |unavailable|
      post connect_purchase_inbox_path, params: { account_id: unavailable.id }
      assert_response :not_found
    end
    assert_equal @account.id, @user.reload.preferences.fetch("purchase_phones").values.sole.fetch("account_id")
  end

  test "received Interac deposits are inflows and distinct connections can coexist" do
    account = @user.family.accounts.create!(name: "Interac", accountable: Depository.new, currency: "CAD", balance: 100)
    post connect_purchase_inbox_path, params: { account_id: account.id }
    auth = { "Authorization" => "Bearer #{css_select('code').last.text}" }
    post "/purchase_alerts", headers: auth, params: @purchase.merge(currency: "CAD", kind: "interac_in"), as: :json
    assert_response :created
    assert_equal BigDecimal("-48.5"), account.entries.find_by!(external_id: @purchase[:event_id]).amount
    post "/purchase_alerts", headers: @auth, params: @purchase.merge(event_id: "b" * 64), as: :json
    assert_response :created
  end

  test "rejects wrong currency, negative amounts and revoked phones" do
    assert_no_difference -> { Entry.count } do
      [ { currency: "XXX" }, { amount: "-10" } ].each do |invalid|
        post "/purchase_alerts", headers: @auth, params: @purchase.merge(invalid), as: :json
        assert_response :unprocessable_entity
      end
      delete disconnect_purchase_inbox_path
      post "/purchase_alerts", headers: @auth, params: @purchase, as: :json
      assert_response :unauthorized
    end
  end
end
