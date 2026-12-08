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
    select "#{accounts(:depository).name} · #{accounts(:depository).currency}", from: "Finance account"
    click_button "Copy saved money entries", exact: true
    assert_text "Copied 1 entries. 0 were already copied to this account."
    click_button "Copy saved money entries", exact: true
    assert_text "Copied 0 entries. 1 were already copied to this account."
    copied = accounts(:depository).entries.where(source: "milo")
    assert_equal 1, copied.count
    assert_equal BigDecimal("12.50"), copied.first.amount
  end

  test "Sure remains the home and opens Milo tools from the dashboard" do
    visit root_path
    assert_selector "#netWorthChart"
    page.save_screenshot(Rails.root.join("tmp/screenshots/milo-sure-dashboard-desktop.png"))
    page.driver.browser.manage.window.resize_to(430, 932)
    assert_equal false, page.evaluate_script("document.documentElement.scrollWidth > window.innerWidth")
    page.save_screenshot(Rails.root.join("tmp/screenshots/milo-sure-dashboard-mobile.png"))
    within "#milo-day" do
      assert_text "Your day, alongside your finances"
      assert_link "Purchase inbox", href: purchase_inbox_path
      assert_link "Budgets", href: budgets_path
      assert_link "Savings goals", href: goals_path
      click_link "0 tasks to do"
    end
    assert_current_path milo_path(tab: "tasks")
    assert_selector "h2", text: "Your lists"
    fill_in "Pick up groceries", with: "Plan tomorrow"
    click_button "Add task", exact: true
    assert_selector ".record", text: "Plan tomorrow"
    click_link "Back to dashboard"
    assert_current_path root_path
    within "#milo-day" do
      assert_text "1 task to do"
      click_link "0 saved places"
    end
    assert_current_path milo_path(tab: "places")
    assert_selector "h2", text: "Your saved places"
  end
end
