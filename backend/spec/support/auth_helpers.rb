module AuthHelpers
  def json_headers(token: nil)
    headers = { "Content-Type" => "application/json", "Accept" => "application/json" }
    headers["Authorization"] = "Bearer #{token}" if token
    headers
  end

  def auth_headers_for(user)
    json_headers(token: JwtService.encode(user))
  end

  def json_response
    JSON.parse(response.body)
  end
end
