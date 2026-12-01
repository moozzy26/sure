require "minitest/autorun"
module Milo; end unless defined?(Milo)
require_relative "../../../app/models/milo/document"

class Milo::DocumentTest < Minitest::Test
  def setup
    @data = Milo::Document.empty
    @data["entries"] << { "id" => "one", "date" => "2026-11-30", "type" => "expense", "cents" => 1250, "note" => "Lunch", "category" => "Food" }
  end

  def test_accepts_all_milo_record_types
    @data["reminders"] << { "id" => "r", "title" => "Call", "due" => "2026-12-01T15:00:00+03:00", "done" => false }
    @data["tasks"] << { "id" => "t", "title" => "Read", "list" => "Personal", "done" => true }
    @data["places"] << { "id" => "p", "title" => "Home", "address" => "Riyadh", "note" => "" }
    @data["earnings"] << { "id" => "e", "title" => "Work", "due" => "2026-12-01", "cents" => 500, "kind" => "gig" }
    @data["goals"]["2026-12"] = { "budget" => 500, "savings" => 100 }
    @data["savingsTarget"] = { "amount" => 1000, "opening" => 0, "startDate" => "2026-11-30", "deadline" => "2026-12", "currency" => "SAR" }
    assert_equal @data, Milo::Document.validate!(@data)
  end

  def test_rejects_invalid_money_dates_duplicates_and_unexpected_fields
    [ -1, 1.1, "100", 1_000_000_000_001 ].each do |amount|
      invalid = Marshal.load(Marshal.dump(@data))
      invalid["entries"][0]["cents"] = amount
      assert_raises(Milo::Document::Invalid) { Milo::Document.validate!(invalid) }
    end
    @data["entries"][0]["date"] = "2026-02-30"
    assert_raises(Milo::Document::Invalid) { Milo::Document.validate!(@data) }
    @data["entries"][0]["date"] = "2026-11-30"
    @data["entries"] << @data["entries"][0].dup
    assert_raises(Milo::Document::Invalid) { Milo::Document.validate!(@data) }
    @data["entries"].pop
    @data["user_id"] = "another-user"
    assert_raises(Milo::Document::Invalid) { Milo::Document.validate!(@data) }
  end

  def test_rejects_oversize_and_malformed_collections
    [ nil, [], { "entries" => "invalid" } ].each do |invalid|
      assert_raises(Milo::Document::Invalid) { Milo::Document.validate!(invalid) }
    end
    @data["places"] = 210.times.map { |n| { "id" => n.to_s, "title" => "A", "address" => "B", "note" => "x" * 10_000 } }
    assert_raises(Milo::Document::Invalid) { Milo::Document.validate!(@data) }
  end
end
