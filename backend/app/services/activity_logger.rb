module ActivityLogger
  module_function

  def log(event_type:, entity_type:, summary:, entity_id: nil)
    ActivityLog.create!(
      event_type: event_type.to_s[0, 40],
      entity_type: entity_type.to_s[0, 32],
      entity_id: entity_id,
      summary: summary.to_s[0, 280]
    )
  end
end
