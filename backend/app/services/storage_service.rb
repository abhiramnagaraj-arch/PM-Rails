require "fileutils"
require "securerandom"

module StorageService
  module_function

  def root_dir
    File.expand_path(ENV.fetch("STORAGE_ROOT", Rails.root.join("storage").to_s))
  end

  def resolve_path!(storage_key)
    root = root_dir
    candidate = File.expand_path(File.join(root, storage_key))
    unless candidate.start_with?(root + File::SEPARATOR)
      raise ApiErrors::BadRequestError.new("Invalid storage key path.")
    end

    candidate
  end

  def write(bytes:, prefix:, extension:)
    key = "#{prefix}/#{SecureRandom.uuid}#{extension}"
    full_path = resolve_path!(key)
    FileUtils.mkdir_p(File.dirname(full_path))
    File.binwrite(full_path, bytes)
    key
  end

  def read(storage_key)
    full_path = resolve_path!(storage_key)
    raise ApiErrors::NotFoundError.new("Stored file could not be found.") unless File.exist?(full_path)

    File.binread(full_path)
  end

  def delete(storage_key)
    full_path = resolve_path!(storage_key)
    File.delete(full_path) if File.exist?(full_path)
  end
end
