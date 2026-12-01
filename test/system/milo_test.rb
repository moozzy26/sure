require "application_system_test_case"

class MiloTest < ApplicationSystemTestCase
  setup do
    @user = users(:family_admin)
    data = Milo::Document.empty
    data["currency"] = accounts(:depository).currency
    data["entries"] << {
      "id" => "milo-system-expense", "date" => Date.current.iso8601,
      "type" => "expense", "cents" => 1250, "note" => "Lunch", "category" => "Food"
    }
    @user.with_locked_preferences { |preferences| preferences["preview_features_enabled"] = true }
    Milo::Store.new(@user).write(data: data, revision: 0)
    sign_in @user
  end

  test "Milo saves to Sure and copies money only once" do
    visit milo_path
    assert_selector "h1", text: "Make room for your day."

    click_button "More", exact: true
    click_button "Lists", exact: true
    fill_in "Pick up groceries", with: "Buy milk"
    click_button "Add task", exact: true
    assert_selector ".record", text: "Buy milk"

    refresh
    click_button "More", exact: true
    click_button "Lists", exact: true
    assert_selector ".record", text: "Buy milk"
    assert_equal "Buy milk", @user.reload.preferences.dig("milo", "data", "tasks", 0, "title")

    click_button "More", exact: true
    select "#{accounts(:depository).name} · #{accounts(:depository).currency}", from: "Sure account"
    click_button "Copy saved money entries", exact: true
    assert_text "Copied 1 entries. 0 were already copied to this account."
    click_button "Copy saved money entries", exact: true
    assert_text "Copied 0 entries. 1 were already copied to this account."
    copied = accounts(:depository).entries.where(source: "milo")
    assert_equal 1, copied.count
    assert_equal BigDecimal("12.50"), copied.first.amount
  end
end
