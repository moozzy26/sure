require "test_helper"

class MiloDaybookControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:family_admin)
    @user.with_locked_preferences { |prefs| prefs["preview_features_enabled"] = true }
    sign_in @user
    @headers = { "X-Milo-User" => @user.id }
    @account = accounts(:depository)
    @params = { account_id: @account.id, date: Date.current.iso8601, batch: SecureRandom.uuid }
  end

  test "a day of gigs, farm costs, credit and a partial collection stays balanced on retry" do
    rows = [
      { area: "gig", kind: "income", name: "Ali", cents: 15000 },
      { area: "gig", kind: "income", name: "Sam", cents: 12000 },
      { area: "farm", kind: "expense", name: "Feed", cents: 8000 },
      { area: "farm", kind: "receivable", name: "Egg delivery", cents: 9000 }
    ]
    assert_difference -> { @account.entries.count }, 3 do
      2.times { save(rows: rows) }
    end
    credit = response.parsed_body.fetch("credit").sole
    assert_equal 9000, credit.fetch("remaining")
    assert_equal 19000, response.parsed_body.fetch("rows").reject { |row| row["area"] == "other" }.sum { |r| r["cents"] }
    assert_difference -> { @account.entries.count }, 1 do
      2.times { save(batch: "a" * 36, rows: [ { settle: credit.fetch("id"), cents: 3000 } ]) }
    end
    assert_equal 6000, response.parsed_body["credit"].sole["remaining"]
    save(target: 120000)
    assert_equal 120000, response.parsed_body["target"]
    save({ batch: SecureRandom.uuid, rows: [ { settle: credit.fetch("id"), cents: 6100 } ] }, :unprocessable_entity)
  end

  test "bad rows roll back the batch" do
    assert_no_difference -> { Entry.count } do
      save({ rows: [ { area: "farm", kind: "income", name: "Eggs", cents: 100 }, { cents: -10 } ] }, :unprocessable_entity)
    end
  end

  private
    def save(values, status = :success)
      post "/milo/daybook", params: @params.merge(values), headers: @headers, as: :json
      assert_response status
    end
end
