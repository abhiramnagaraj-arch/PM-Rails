module NotificationSerializer
  module_function

  def render(notification)
    {
      id: notification.id,
      event_type: notification.event_type,
      entity_type: notification.entity_type,
      entity_id: notification.entity_id,
      title: notification.title,
      message: notification.message,
      link_path: notification.link_path,
      actor_name: notification.actor_user&.name,
      is_read: notification.read?,
      read_at: notification.read_at&.utc&.iso8601,
      created_at: notification.created_at&.utc&.iso8601
    }
  end
end
