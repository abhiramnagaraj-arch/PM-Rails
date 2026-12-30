module MentionParser
  MENTION_REGEX = /@([a-zA-Z0-9][a-zA-Z0-9._-]{1,60})/

  module_function

  # Extracts @tokens (e.g. @aditya.karun, @girish) and resolves matching active Users.
  def extract_users(text)
    tokens = text.to_s.scan(MENTION_REGEX).flatten.map(&:downcase).uniq
    return [] if tokens.empty?

    active_users = User.where(is_active: true).to_a
    active_users.select do |user|
      email_prefix = user.email.to_s.split("@").first.to_s.downcase
      first_token = user.name.to_s.downcase.split(/\s+/).first.to_s
      tokens.include?(email_prefix) || (first_token.length >= 2 && tokens.include?(first_token))
    end.uniq(&:id)
  end
end
