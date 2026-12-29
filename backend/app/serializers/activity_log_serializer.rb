module ActivityLogSerializer
  module_function

  def render(log)
    {
      id: log.id,
      event_type: log.event_type,
      entity_type: log.entity_type,
      entity_id: log.entity_id,
      summary: log.summary,
      created_at: log.created_at&.utc&.iso8601
    }
  end
end
