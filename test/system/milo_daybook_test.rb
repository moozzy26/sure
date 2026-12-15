require "application_system_test_case"

class MiloDaybookTest < ApplicationSystemTestCase
  test "enter several visits and farm spending from the mobile dashboard" do
    user = users(:family_admin)
    user.with_locked_preferences { |prefs| prefs["preview_features_enabled"] = true }
    sign_in user
    page.driver.browser.manage.window.resize_to(412, 915)
    visit root_path
    within "#milo-day" do
      assert_link "Purchase inbox"
      click_link "Farm & gigs"
    end
    assert_selector "h1", text: "Farm & gigs"
    assert_text "Daily cash flow"
    select "Checking Account · USD", from: "Post to"
    assert_text "Daily cash flow"
    fill_in "Speak or type one item per line", with: "Visited Sam for 150 then visited Jo for 200 then spent 45 on feed"
    click_button "Review entries"
    assert_text "Net change · $305.00"
    assert_difference -> { accounts(:depository).entries.count }, 3 do
      click_button "Save 3 to Checking Account"
      assert_text "Saved to Checking Account."
    end
    fill_in "Monthly net target", with: "1000"
    click_button "Save monthly plan"
    assert_text "Monthly plan saved."
    refresh
    assert_text "Visited Sam for 150"
    assert_selector "progress[max='100000']"
    assert_equal false, page.evaluate_script("document.documentElement.scrollWidth > window.innerWidth")
    page.save_screenshot(Rails.root.join("tmp/screenshots/milo-daybook.png"))
  end
end
