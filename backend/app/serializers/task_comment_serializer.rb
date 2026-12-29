module TaskCommentSerializer
  module_function

  def render(comment)
    {
      id: comment.id,
      task_id: comment.task_id,
      author_user_id: comment.author_user_id,
      author_name: comment.author_name,
      body: comment.body,
      created_at: comment.created_at&.utc&.iso8601
    }
  end
end
