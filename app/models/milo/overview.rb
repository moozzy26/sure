class Milo::Overview
  attr_reader :reminder_count, :task_count, :place_count, :reminders

  def initialize(user)
    data = Milo::Store.new(user).read.fetch(:data)
    active = data.fetch("reminders").reject { |reminder| reminder["done"] }
    @reminder_count = active.size
    @task_count = data.fetch("tasks").count { |task| !task["done"] }
    @place_count = data.fetch("places").size
    @reminders = active.sort_by { |reminder| reminder["due"].present? ? Time.iso8601(reminder["due"]).to_f : Float::INFINITY }.first(3)
  end
end
