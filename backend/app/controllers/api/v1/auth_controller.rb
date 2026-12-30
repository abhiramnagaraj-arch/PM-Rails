module Api
  module V1
    class AuthController < ApplicationController
      before_action :authenticate_user!, only: %i[me change_password]
      before_action :require_manager!, only: %i[list_users reset_password update_status]
      before_action :require_super_admin!, only: %i[update_role]

      def login
        body = json_body
        email = require_email(body, "email")
        password = require_string(body, "password", min: 1, max: 128, strip: false)

        user = User.includes(:employee).where("LOWER(email) = ?", email).first
        unless user && user.is_active && user.authenticate(password)
          raise ApiErrors::UnauthorizedError.new("Invalid email or password.")
        end

        token = JwtService.encode(user)
        render json: {
          access_token: token,
          token_type: "bearer",
          user: UserSerializer.render(user)
        }
      end

      def me
        render json: UserSerializer.render(current_user)
      end

      def change_password
        body = json_body
        current_password = require_string(body, "current_password", min: 1, max: 128, strip: false)
        new_password = require_string(body, "new_password", min: 6, max: 128, strip: false)

        unless current_user.authenticate(current_password)
          raise ApiErrors::BadRequestError.new("Current password is incorrect.")
        end
        if new_password == current_password
          raise ApiErrors::BadRequestError.new("New password must be different from current password.")
        end

        current_user.update!(password: new_password)
        render json: { message: "Password updated successfully." }
      end

      def list_users
        authorize! :read, User
        users = User.includes(:employee).order(role: :asc, name: :asc)
        render json: users.map { |u| UserSerializer.render(u) }
      end

      def update_role
        user_id = parse_id_param!(:user_id)
        body = json_body
        new_role = require_enum(body, "role", User::ROLES)

        target = User.includes(:employee).find_by(id: user_id)
        raise ApiErrors::NotFoundError.new("User with id #{user_id} was not found.") unless target
        authorize! :update_role, target

        if target.id == current_user.id && new_role != "super_admin"
          raise ApiErrors::BadRequestError.new("You cannot remove your own super admin role.")
        end

        old_role = target.role
        target.update!(role: new_role)
        ActivityLogger.log(
          event_type: "role_changed",
          entity_type: "user",
          entity_id: target.id,
          summary: "#{current_user.name} changed #{target.name}'s role: #{old_role.upcase} → #{target.role.upcase}"
        )
        render json: UserSerializer.render(target)
      end

      def reset_password
        user_id = parse_id_param!(:user_id)
        body = json_body
        new_password = require_string(body, "new_password", min: 6, max: 128, strip: false)

        target = User.includes(:employee).find_by(id: user_id)
        raise ApiErrors::NotFoundError.new("User with id #{user_id} was not found.") unless target
        unless current_ability.can?(:reset_password, target)
          raise ApiErrors::ForbiddenError.new("Only Super Admin can override passwords for Admin or Super Admin accounts.")
        end

        target.update!(password: new_password)
        ActivityLogger.log(
          event_type: "password_reset",
          entity_type: "user",
          entity_id: target.id,
          summary: "#{current_user.name} reset password for #{target.name}"
        )
        render json: { message: "Password reset for #{target.name}." }
      end

      def update_status
        user_id = parse_id_param!(:user_id)
        body = json_body
        is_active = require_bool(body, "is_active")

        target = User.includes(:employee).find_by(id: user_id)
        raise ApiErrors::NotFoundError.new("User with id #{user_id} was not found.") unless target
        unless current_ability.can?(:update_status, target)
          raise ApiErrors::ForbiddenError.new("Only Super Admin can activate or deactivate Admin or Super Admin accounts.")
        end
        if target.id == current_user.id && !is_active
          raise ApiErrors::BadRequestError.new("You cannot deactivate your own super admin account.")
        end

        target.update!(is_active: is_active)
        action = is_active ? "reactivated" : "deactivated"
        ActivityLogger.log(
          event_type: "user_status",
          entity_type: "user",
          entity_id: target.id,
          summary: "#{current_user.name} #{action} #{target.name}'s account"
        )
        render json: UserSerializer.render(target)
      end
    end
  end
end
