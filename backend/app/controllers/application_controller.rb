class ApplicationController < ActionController::API
  attr_reader :current_user

  rescue_from ApiErrors::ApiError, with: :render_api_error
  rescue_from CanCan::AccessDenied do |err|
    render json: { error: { code: "FORBIDDEN", message: err.message.presence || "You do not have permission to perform this action." } },
           status: :forbidden
  end
  rescue_from ActiveRecord::RecordNotFound do |err|
    render json: { error: { code: "NOT_FOUND", message: err.message } }, status: :not_found
  end
  rescue_from ActiveRecord::RecordNotUnique do
    render json: { error: { code: "CONFLICT", message: "A record with that unique value already exists." } },
           status: :conflict
  end
  rescue_from ActiveRecord::RecordInvalid do |err|
    details = err.record.errors.map { |e| { field: e.attribute.to_s, message: e.message } }
    first = details.first
    msg = first ? "#{first[:field]}: #{first[:message]}" : "Invalid request payload."
    render json: { error: { code: "VALIDATION_ERROR", message: msg, details: details } },
           status: :unprocessable_content
  end
  rescue_from ActionController::ParameterMissing do |err|
    field = err.param.to_s
    render json: {
      error: {
        code: "VALIDATION_ERROR",
        message: "#{field}: is required",
        details: [{ field: field, message: "is required" }]
      }
    }, status: :unprocessable_content
  end
  rescue_from ActionDispatch::Http::Parameters::ParseError do
    render json: {
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid JSON request body.",
        details: [{ field: "body", message: "must be valid JSON" }]
      }
    }, status: :unprocessable_content
  end

  def route_not_found
    render json: { error: { code: "NOT_FOUND", message: "Route '#{request.path}' was not found." } },
           status: :not_found
  end

  private

  def render_api_error(err)
    payload = { code: err.code, message: err.message }
    payload[:details] = err.details if err.details
    render json: { error: payload }, status: err.status
  end

  def authenticate_user!
    auth_header = request.headers["Authorization"].to_s
    unless auth_header.start_with?("Bearer ")
      raise ApiErrors::UnauthorizedError.new("Missing or invalid Authorization header.")
    end

    token = auth_header.delete_prefix("Bearer ").strip
    raise ApiErrors::UnauthorizedError.new("Missing authentication token.") if token.empty?

    claims = JwtService.decode(token)
    user_id = claims["sub"]
    raise ApiErrors::UnauthorizedError.new("Invalid token subject.") if user_id.blank?

    user = User.find_by(id: user_id)
    unless user && user.is_active
      raise ApiErrors::UnauthorizedError.new("User account is inactive or no longer exists.")
    end

    @current_user = user
  end

  def current_ability
    @current_ability ||= Ability.new(current_user)
  end

  def require_manager!
    authenticate_user!
    return if current_user.can_manage

    raise ApiErrors::ForbiddenError.new("This action requires Admin or Super Admin privileges.")
  end

  def require_super_admin!
    authenticate_user!
    return if current_user.super_admin?

    raise ApiErrors::ForbiddenError.new("This action requires Super Admin privileges.")
  end

  def require_admin!
    require_super_admin!
  end

  def json_body
    @json_body ||= begin
      raw = request.raw_post.to_s
      if raw.strip.empty?
        {}
      else
        parsed = JSON.parse(raw)
        unless parsed.is_a?(Hash)
          raise validation_error!("body", "must be a JSON object")
        end

        parsed
      end
    rescue JSON::ParserError
      raise validation_error!("body", "must be valid JSON")
    end
  end

  def validation_error!(field, message)
    label = field.to_s.empty? ? message : "#{field}: #{message}"
    ApiErrors::ValidationError.new(label, details: [{ field: field.to_s, message: message }])
  end

  def parse_id_param!(name = :id)
    raw = params[name].to_s
    val = Integer(raw, exception: false)
    unless val && val >= 1 && raw.match?(/\A\d+\z/)
      raise ApiErrors::NotFoundError.new("Invalid #{name} '#{raw}'.")
    end

    val
  end

  def parse_query_int(name, default:, min:, max:)
    return default if !params.key?(name) || params[name].nil? || params[name].to_s.strip.empty?

    raw = params[name].to_s.strip
    val = Integer(raw, exception: false)
    unless val && raw.match?(/\A-?\d+\z/)
      raise validation_error!(name, "must be an integer")
    end
    raise validation_error!(name, "must be at least #{min}") if val < min
    raise validation_error!(name, "must be at most #{max}") if val > max

    val
  end

  def require_string(hash, field, min:, max:, strip: true)
    raise validation_error!(field, "is required") unless hash.key?(field)

    val = hash[field]
    raise validation_error!(field, "must be a string") unless val.is_a?(String)

    val = val.strip if strip
    raise validation_error!(field, "must be at least #{min} character#{min == 1 ? '' : 's'}") if val.length < min
    raise validation_error!(field, "must be at most #{max} characters") if val.length > max

    val
  end

  def optional_string(hash, field, max:, strip: true)
    return nil unless hash.key?(field)

    val = hash[field]
    return nil if val.nil?
    raise validation_error!(field, "must be a string") unless val.is_a?(String)

    val = val.strip if strip
    return nil if val.empty?
    raise validation_error!(field, "must be at most #{max} characters") if val.length > max

    val
  end

  def require_email(hash, field)
    val = require_string(hash, field, min: 3, max: 255, strip: true).downcase
    unless val.match?(Employee::EMAIL_REGEX)
      raise validation_error!(field, "must be a valid email address")
    end

    val
  end

  def require_enum(hash, field, allowed)
    raise validation_error!(field, "is required") unless hash.key?(field)

    val = hash[field]
    raise validation_error!(field, "must be one of: #{allowed.join(', ')}") unless val.is_a?(String) && allowed.include?(val)

    val
  end

  def optional_enum(hash, field, allowed, default: nil)
    return default unless hash.key?(field) && !hash[field].nil?

    val = hash[field]
    raise validation_error!(field, "must be one of: #{allowed.join(', ')}") unless val.is_a?(String) && allowed.include?(val)

    val
  end

  def require_int(hash, field, min:, max: nil)
    raise validation_error!(field, "is required") unless hash.key?(field)

    val = hash[field]
    raise validation_error!(field, "must be an integer") unless val.is_a?(Integer)
    raise validation_error!(field, "must be at least #{min}") if val < min
    raise validation_error!(field, "must be at most #{max}") if max && val > max

    val
  end

  def optional_int(hash, field, min:, max: nil, default: nil)
    return default unless hash.key?(field)

    val = hash[field]
    return nil if val.nil?
    raise validation_error!(field, "must be an integer") unless val.is_a?(Integer)
    raise validation_error!(field, "must be at least #{min}") if val < min
    raise validation_error!(field, "must be at most #{max}") if max && val > max

    val
  end

  def require_bool(hash, field)
    raise validation_error!(field, "is required") unless hash.key?(field)

    val = hash[field]
    raise validation_error!(field, "must be a boolean") unless val == true || val == false

    val
  end

  def optional_date(hash, field)
    return nil unless hash.key?(field)

    val = hash[field]
    return nil if val.nil? || (val.is_a?(String) && val.strip.empty?)
    raise validation_error!(field, "must be a YYYY-MM-DD date string") unless val.is_a?(String) && val.strip.match?(/\A\d{4}-\d{2}-\d{2}\z/)

    Date.iso8601(val.strip)
  rescue Date::Error
    raise validation_error!(field, "must be a valid YYYY-MM-DD date")
  end
end
