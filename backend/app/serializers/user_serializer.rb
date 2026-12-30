module UserSerializer
  module_function

  def render(user)
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      employee_id: user.employee_id,
      employee_role: user.employee&.role,
      is_active: user.is_active,
      is_super_admin: user.super_admin?,
      is_admin: user.admin?,
      can_manage: user.can_manage,
      created_at: user.created_at&.utc&.iso8601
    }
  end
end
