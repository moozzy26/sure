require "test_helper"

class MiloControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:family_admin)
    @user.with_locked_preferences { |prefs| prefs["preview_features_enabled"] = true }
    sign_in @user
    @headers = { "X-Milo-User" => @user.id.to_s }
    @data = Milo::Document.empty
  end

  test "renders the authenticated application shell" do
    get milo_path
    assert_response :success
    assert_select "meta[name=milo-user][content=?]", @user.id
    assert_select "script[type=module][src^='/milo-assets/']"
    assert_equal "no-store", response.headers["Cache-Control"]
  end

  test "requires sign-in and preview access" do
    @user.with_locked_preferences { |prefs| prefs["preview_features_enabled"] = false }
    get milo_path
    assert_redirected_to root_path
    delete session_path(@user.sessions.order(:created_at).last)
    get milo_path
    assert_response :redirect
  end

  test "stores all records privately and rejects stale writes" do
    @data["tasks"] << { "id" => "task-one", "title" => "Read", "list" => "Personal", "done" => false }
    put "/milo/data", params: { milo: { data: @data, revision: 0 } }, headers: @headers, as: :json
    assert_response :success
    assert_equal 1, response.parsed_body["revision"]
    get "/milo/data", headers: @headers, as: :json
    assert_equal @data, response.parsed_body["data"]
    put "/milo/data", params: { milo: { data: Milo::Document.empty, revision: 0 } }, headers: @headers, as: :json
    assert_response :conflict
    assert_equal @data, @user.reload.preferences.dig("milo", "data")
    assert @user.preferences["preview_features_enabled"]
    member = users(:family_member)
    member.with_locked_preferences { |prefs| prefs["preview_features_enabled"] = true }
    sign_in member
    get "/milo/data", headers: { "X-Milo-User" => member.id }, as: :json
    assert_response :success
    assert_equal Milo::Document.empty, response.parsed_body["data"]
  end

  test "a sign-in change cannot write into another user account" do
    put "/milo/data", params: { milo: { data: @data, revision: 0 } }, headers: { "X-Milo-User" => users(:family_member).id }, as: :json
    assert_response :conflict
    assert_nil @user.reload.preferences["milo"]
  end

  test "invalid documents leave stored data intact" do
    @data["entries"] = "invalid"
    put "/milo/data", params: { milo: { data: @data, revision: 0 } }, headers: @headers, as: :json
    assert_response :unprocessable_entity
    assert_nil @user.reload.preferences["milo"]
  end

  test "rejects malformed payloads and guest access" do
    put "/milo/data", params: { milo: { data: "invalid", revision: 0 } }, headers: @headers, as: :json
    assert_response :unprocessable_entity
    guest = users(:intro_user)
    guest.with_locked_preferences { |prefs| prefs["preview_features_enabled"] = true }
    sign_in guest
    put "/milo/data", params: { milo: { data: @data, revision: 0 } }, headers: { "X-Milo-User" => guest.id }, as: :json
    assert_response :forbidden
  end

  test "retains Rails CSRF protection" do
    previous = ActionController::Base.allow_forgery_protection
    ActionController::Base.allow_forgery_protection = true
    put "/milo/data", params: { milo: { data: @data, revision: 0 } }, headers: @headers, as: :json
    assert_response :unprocessable_entity
  ensure
    ActionController::Base.allow_forgery_protection = previous
  end

  test "imports atomically retain a persistent recovery copy" do
    original = @data.deep_dup
    original["tasks"] << { "id" => "old", "title" => "Keep", "list" => "Personal", "done" => false }
    Milo::Store.new(@user).write(data: original, revision: 0)
    put "/milo/data", params: { milo: { data: @data, revision: 1, before_import: true } }, headers: @headers, as: :json
    assert_response :success
    get "/milo/recovery", headers: @headers, as: :json
    assert_equal original, response.parsed_body["data"]
  end

  test "copies money with correct signs and skips repeated copies" do
    account = accounts(:depository)
    @data["currency"] = account.currency
    @data["entries"] = [
      { "id" => "in", "date" => Date.current.iso8601, "type" => "income", "cents" => 12345, "note" => "Salary", "category" => "Work" },
      { "id" => "out", "date" => Date.current.iso8601, "type" => "expense", "cents" => 750, "note" => "Lunch", "category" => "Food" }
    ]
    Milo::Store.new(@user).write(data: @data, revision: 0)
    post "/milo/transactions", params: { account_id: account.id }, headers: @headers, as: :json
    assert_response :success
    assert_equal 2, response.parsed_body["created"]
    assert_equal [ BigDecimal("-123.45"), BigDecimal("7.50") ], account.entries.where(source: "milo").order(:amount).pluck(:amount)
    post "/milo/transactions", params: { account_id: account.id }, headers: @headers, as: :json
    assert_response :success
    assert_equal({ "created" => 0, "skipped" => 2 }, response.parsed_body)
  end

  test "rejects foreign accounts and currency mismatches" do
    foreign = accounts(:depository).dup
    foreign.family = families(:empty)
    foreign.owner = users(:empty)
    foreign.accountable = Depository.new
    foreign.save!
    post "/milo/transactions", params: { account_id: foreign.id }, headers: @headers, as: :json
    assert_response :not_found
    @data["currency"] = accounts(:depository).currency == "SAR" ? "USD" : "SAR"
    Milo::Store.new(@user).write(data: @data, revision: 0)
    post "/milo/transactions", params: { account_id: accounts(:depository).id }, headers: @headers, as: :json
    assert_response :unprocessable_entity
  end
end
