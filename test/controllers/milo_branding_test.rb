require "test_helper"

class MiloBrandingTest < ActionDispatch::IntegrationTest
  test "signed out users can read the license and corresponding source links" do
    get open_source_path

    assert_response :success
    assert_select "h1", "Open-source information"
    assert_select "a[href='https://github.com/moozzy26/sure/tree/feat/milo-companion']"
    assert_select "a[href='/milo-license.txt']"
    assert_includes response.body, "Sure, a community fork of Maybe Finance"
  end

  test "login identifies the app as Milo and exposes open source information" do
    get new_session_path

    assert_response :success
    assert_select "title", "Milo"
    assert_select "img[alt='Milo']"
    assert_select "a[href='#{open_source_path}']"
    assert_equal "Milo", I18n.t("sessions.new.title")
  end
end
