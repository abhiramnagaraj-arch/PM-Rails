module ApiErrors
  class ApiError < StandardError
    attr_reader :status, :code, :details

    def initialize(message, status:, code:, details: nil)
      super(message)
      @status = status
      @code = code
      @details = details
    end
  end

  class UnauthorizedError < ApiError
    def initialize(message = "Authentication required.")
      super(message, status: :unauthorized, code: "UNAUTHORIZED")
    end
  end

  class ForbiddenError < ApiError
    def initialize(message = "You do not have permission to perform this action.")
      super(message, status: :forbidden, code: "FORBIDDEN")
    end
  end

  class NotFoundError < ApiError
    def initialize(message = "Resource not found.")
      super(message, status: :not_found, code: "NOT_FOUND")
    end
  end

  class ConflictError < ApiError
    def initialize(message = "Resource conflict.")
      super(message, status: :conflict, code: "CONFLICT")
    end
  end

  class BadRequestError < ApiError
    def initialize(message = "Bad request.")
      super(message, status: :bad_request, code: "BAD_REQUEST")
    end
  end

  class ValidationError < ApiError
    def initialize(message, details: [])
      super(message, status: :unprocessable_content, code: "VALIDATION_ERROR", details: details)
    end
  end
end
