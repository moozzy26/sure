require "date"
require "json"

class Milo::Document
  class Invalid < StandardError; end
  CURRENCIES = %w[SAR USD EUR GBP AED EGP INR CAD].freeze
  MAX_BYTES = 2_000_000
  COLLECTIONS = %w[reminders tasks places entries earnings].freeze

  def self.empty
    { "version" => 3, "currency" => "SAR", "goals" => {} }.merge(COLLECTIONS.to_h { |key| [ key, [] ] })
  end

  def self.validate!(data)
    new(data).validate!
  end

  def initialize(data)
    @data = data
  end

  def validate!
    check(@data.is_a?(Hash) && JSON.generate(@data).bytesize <= MAX_BYTES)
    check((@data.keys - (COLLECTIONS + %w[version currency goals savingsTarget])).empty?)
    check(@data["version"] == 3 && CURRENCIES.include?(@data["currency"]))
    COLLECTIONS.each do |key|
      rows = @data[key]
      check(rows.is_a?(Array) && rows.length <= 10_000)
      ids = rows.map do |row|
        check(row.is_a?(Hash) && text?(row["id"]) && !row["id"].empty?)
        validate_row!(key, row)
        row["id"]
      end
      check(ids.uniq.length == ids.length)
    end
    goals = @data["goals"]
    check(goals.is_a?(Hash) && goals.length <= 1200)
    goals.each do |month, goal|
      check(month?(month) && goal.is_a?(Hash) && goal.keys.sort == %w[budget savings])
      check(money?(goal["budget"]) && money?(goal["savings"]))
    end
    if @data.key?("savingsTarget")
      target = @data["savingsTarget"]
      check(target.is_a?(Hash) && target.keys.sort == %w[amount currency deadline opening startDate])
      check(money?(target["amount"]) && target["amount"] > 0 && money?(target["opening"]))
      check(day?(target["startDate"]) && month?(target["deadline"]) && target["deadline"] >= target["startDate"][0, 7])
      check(CURRENCIES.include?(target["currency"]))
    end
    @data
  end

  private
    def check(condition)
      raise Invalid, "Invalid Milo document" unless condition
    end

    def text?(value)
      value.is_a?(String) && value.length <= 10_000
    end

    def money?(value)
      value.is_a?(Integer) && value.between?(0, 1_000_000_000_000)
    end

    def boolean?(value)
      value == true || value == false
    end

    def month?(value)
      value.is_a?(String) && value.match?(/\A\d{4}-(0[1-9]|1[0-2])\z/)
    end

    def day?(value)
      value.is_a?(String) && value.match?(/\A\d{4}-\d{2}-\d{2}\z/) && Date.iso8601(value).iso8601 == value
    rescue Date::Error
      false
    end

    def due?(value)
      return false unless text?(value)
      value.empty? || !!DateTime.iso8601(value)
    rescue Date::Error
      false
    end

    def validate_row!(kind, row)
      fields = case kind
      when "reminders" then %w[id title due done legacyLabel notified]
      when "tasks" then %w[id title list done]
      when "places" then %w[id title address note]
      when "entries" then %w[id date type cents note category earningId]
      when "earnings" then %w[id title due cents kind]
      end
      check((row.keys - fields).empty?)
      check(text?(row["title"])) unless kind == "entries"
      case kind
      when "reminders"
        check(due?(row["due"]) && boolean?(row["done"]))
        check(!row.key?("legacyLabel") || text?(row["legacyLabel"]))
        check(!row.key?("notified") || boolean?(row["notified"]))
      when "tasks"
        check(text?(row["list"]) && boolean?(row["done"]))
      when "places"
        check(text?(row["address"]) && text?(row["note"]))
      when "entries"
        check(day?(row["date"]) && %w[income expense].include?(row["type"]))
        check(money?(row["cents"]) && row["cents"] > 0 && text?(row["note"]) && text?(row["category"]))
        check(!row.key?("earningId") || text?(row["earningId"]))
      when "earnings"
        check(day?(row["due"]) && %w[planned gig].include?(row["kind"]))
        check(money?(row["cents"]) && row["cents"] > 0 && !row["title"].strip.empty?)
      end
    end
end
