Rails.application.routes.draw do
  root to: "root#index"

  namespace :api do
    namespace :v1 do
      get "health", to: "health#show"

      post "auth/login", to: "auth#login"
      get "auth/me", to: "auth#me"
      post "auth/change-password", to: "auth#change_password"
      get "auth/users", to: "auth#list_users"
      patch "auth/users/:user_id/role", to: "auth#update_role"
      post "auth/users/:user_id/reset-password", to: "auth#reset_password"
      patch "auth/users/:user_id/status", to: "auth#update_status"

      get "dashboard/summary", to: "dashboard#summary"
      get "activity", to: "dashboard#activity"
      get "search", to: "dashboard#search"

      get "notifications", to: "notifications#index"
      get "notifications/unread-count", to: "notifications#unread_count"
      patch "notifications/:id/read", to: "notifications#mark_read"
      post "notifications/read-all", to: "notifications#mark_all_read"

      resources :projects, only: %i[index show create update destroy] do
        post "reopen", on: :member
        post "archive", on: :member
        post "restore", on: :member
        get "attachments", to: "attachments#project_index"
        post "attachments", to: "attachments#project_create"
        post "members", to: "projects#add_member"
        post "members/reallocate-alumni", to: "projects#reallocate_alumni"
        patch "members/:employee_id", to: "projects#update_member"
        delete "members/:employee_id", to: "projects#remove_member"
      end

      resources :tasks, only: %i[index show create update destroy] do
        patch "move", on: :member
        post "collaborators", to: "tasks#add_collaborator"
        delete "collaborators/:employee_id", to: "tasks#remove_collaborator"
        get "comments", to: "tasks#list_comments"
        post "comments", to: "tasks#add_comment"
        delete "comments/:comment_id", to: "tasks#delete_comment"
        get "history", to: "tasks#history"
        get "attachments", to: "attachments#task_index"
        post "attachments", to: "attachments#task_create"
      end

      get "attachments/:id/download", to: "attachments#download"
      delete "attachments/:id", to: "attachments#destroy"

      resources :employees, only: %i[index create update destroy] do
        get "profile", on: :member
      end
    end
  end

  match "*unmatched", to: "application#route_not_found", via: :all
end
