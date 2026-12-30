module Api
  module V1
    class EmployeesController < ApplicationController
      before_action :authenticate_user!

      def index
        render json: EmployeeService.list(current_user: current_user)
      end

      def profile
        render json: EmployeeService.profile(parse_id_param!(:id), current_user: current_user)
      end

      def create
        authorize! :create, Employee
        body = json_body
        attrs = {
          name: require_string(body, "name", min: 2, max: 120),
          email: require_email(body, "email"),
          role: require_string(body, "role", min: 2, max: 120),
          vertical: optional_enum(body, "vertical", Employee::VERTICALS, default: "product"),
          capacity_limit: body.key?("capacity_limit") ? require_int(body, "capacity_limit", min: 1, max: 50) : 8
        }
        render json: EmployeeService.create(attrs), status: :created
      end

      def update
        employee_id = parse_id_param!(:id)
        employee = EmployeeService.find!(employee_id)
        authorize! :update, employee

        body = json_body
        attrs = {}
        attrs[:name] = require_string(body, "name", min: 2, max: 120) if body.key?("name")
        attrs[:email] = require_email(body, "email") if body.key?("email")
        attrs[:role] = require_string(body, "role", min: 2, max: 120) if body.key?("role")
        attrs[:vertical] = require_enum(body, "vertical", Employee::VERTICALS) if body.key?("vertical")
        attrs[:capacity_limit] = require_int(body, "capacity_limit", min: 1, max: 50) if body.key?("capacity_limit")

        render json: EmployeeService.update(employee_id, attrs, current_user: current_user)
      end

      def destroy
        employee = EmployeeService.find!(parse_id_param!(:id))
        authorize! :destroy, employee

        EmployeeService.delete(employee.id)
        head :no_content
      end
    end
  end
end
