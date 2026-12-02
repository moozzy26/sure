require "test_helper"

class Milo::OverviewTest < ActiveSupport::TestCase
  test "summarizes only the signed-in user's active companion records" do
    user = users(:family_admin)
    other = users(:family_member)
    data = Milo::Document.empty
    data["reminders"] = [
      { "id" => "later", "title" => "Later", "due" => 2.days.from_now.iso8601, "done" => false },
      { "id" => "done", "title" => "Finished", "due" => 1.day.ago.iso8601, "done" => true },
      { "id" => "first", "title" => "First", "due" => 1.day.from_now.iso8601, "done" => false }
    ]
    data["tasks"] = [ { "id" => "task", "title" => "My task", "list" => "Home", "done" => false } ]
    Milo::Store.new(user).write(data: data, revision: 0)
    summary = Milo::Overview.new(user.reload)
    assert_equal 2, summary.reminder_count
    assert_equal [ "First", "Later" ], summary.reminders.pluck("title")
    assert_equal 1, summary.task_count
    assert_equal 0, summary.place_count
    assert_equal 0, Milo::Overview.new(other).reminder_count
    assert_equal 0, Milo::Overview.new(other).task_count
  end
end
