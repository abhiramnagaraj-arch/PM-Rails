module AttachmentValidator
  PNG_MAGIC  = "\x89PNG\r\n\x1a\n".b.freeze
  JPEG_MAGIC = "\xFF\xD8\xFF".b.freeze
  GIF87_MAGIC = "GIF87a".b.freeze
  GIF89_MAGIC = "GIF89a".b.freeze
  PDF_MAGIC  = "%PDF-".b.freeze
  RIFF_MAGIC = "RIFF".b.freeze
  WEBP_MAGIC = "WEBP".b.freeze

  DEFAULT_MAX_BYTES = 10 * 1024 * 1024 # 10 MB

  module_function

  def max_bytes
    ENV.fetch("MAX_ATTACHMENT_BYTES", DEFAULT_MAX_BYTES.to_s).to_i
  end

  # Strictly sniffs binary file header bytes — NEVER trusts filename or browser Content-Type.
  def detect_content_type(bytes)
    head = bytes.byteslice(0, 16).to_s.b
    return "image/png" if head.start_with?(PNG_MAGIC)
    return "image/jpeg" if head.start_with?(JPEG_MAGIC)
    return "image/gif" if head.start_with?(GIF87_MAGIC) || head.start_with?(GIF89_MAGIC)
    return "image/webp" if head.bytesize >= 12 && head.byteslice(0, 4) == RIFF_MAGIC && head.byteslice(8, 4) == WEBP_MAGIC
    return "application/pdf" if head.start_with?(PDF_MAGIC)

    nil
  end

  def extension_for(content_type)
    case content_type
    when "image/png" then ".png"
    when "image/jpeg" then ".jpg"
    when "image/gif" then ".gif"
    when "image/webp" then ".webp"
    when "application/pdf" then ".pdf"
    else ""
    end
  end

  def sanitize_filename(raw_name)
    cleaned = File.basename(raw_name.to_s.tr("\\", "/")).gsub(/[^\w.\- ()]/, "_").strip
    cleaned = "attachment" if cleaned.empty?
    cleaned[0, 255]
  end

  def validate!(raw_bytes:, original_filename:)
    if raw_bytes.nil? || raw_bytes.bytesize == 0
      raise ApiErrors::ValidationError.new("file: cannot be empty", details: [{ field: "file", message: "cannot be empty" }])
    end

    if raw_bytes.bytesize > max_bytes
      limit_mb = (max_bytes.to_f / (1024 * 1024)).round(1)
      raise ApiErrors::ValidationError.new(
        "file: exceeds maximum allowed size of #{limit_mb} MB",
        details: [{ field: "file", message: "exceeds maximum allowed size of #{limit_mb} MB" }]
      )
    end

    detected = detect_content_type(raw_bytes)
    unless detected
      raise ApiErrors::ValidationError.new(
        "file: unsupported file type. Only valid PNG, JPEG, GIF, WebP images and PDF documents are allowed.",
        details: [{ field: "file", message: "invalid file signature (only PNG, JPEG, GIF, WebP, PDF allowed)" }]
      )
    end

    {
      content_type: detected,
      extension: extension_for(detected),
      byte_size: raw_bytes.bytesize,
      original_filename: sanitize_filename(original_filename)
    }
  end
end
