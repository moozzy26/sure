class Milo::Store
  class Conflict < StandardError; end

  def initialize(user)
    @user = user
  end

  def read
    stored = @user.preferences&.fetch("milo", nil) || {}
    { data: stored["data"] || Milo::Document.empty, revision: stored.fetch("revision", 0) }
  end

  def recovery
    @user.preferences&.dig("milo", "recovery")
  end

  def write(data:, revision:, before_import: false)
    Milo::Document.validate!(data)
    raise Milo::Document::Invalid unless revision.is_a?(Integer) && revision >= 0

    @user.with_locked_preferences do |preferences|
      previous = preferences["milo"] || {}
      raise Conflict unless previous.fetch("revision", 0) == revision
      preferences["milo"] = previous.merge("data" => data, "revision" => revision + 1)
      if before_import
        preferences["milo"]["recovery"] = previous["data"] || Milo::Document.empty
      end
    end
    read
  end
end
