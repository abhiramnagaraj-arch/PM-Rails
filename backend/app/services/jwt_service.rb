module JwtService
  ALGORITHM = "HS256".freeze

  module_function

  def secret
    ENV.fetch("JWT_SECRET", "avancerpi-dev-secret-change-me-in-production-2026")
  end

  def expire_minutes
    ENV.fetch("JWT_EXPIRE_MINUTES", "720").to_i
  end

  def encode(user)
    now = Time.now.to_i
    payload = {
      sub: user.id.to_s,
      email: user.email,
      name: user.name,
      role: user.role,
      employee_id: user.employee_id,
      iat: now,
      exp: now + (expire_minutes * 60)
    }
    JWT.encode(payload, secret, ALGORITHM)
  end

  def decode(token)
    decoded, = JWT.decode(token, secret, true, { algorithm: ALGORITHM, verify_expiration: true })
    decoded
  rescue JWT::ExpiredSignature
    raise ApiErrors::UnauthorizedError.new("Token has expired. Please sign in again.")
  rescue JWT::DecodeError
    raise ApiErrors::UnauthorizedError.new("Invalid or malformed authentication token.")
  end
end
