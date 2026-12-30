# Idempotent seed script for avancerPI · Pulse (40 employees, 10 projects, 37 tasks, 41 logins)
require "bcrypt"

def slug_email(name)
  cleaned = name.downcase.gsub(/[^a-z0-9]+/, ".").gsub(/\A\.|\.\z/, "")
  "#{cleaned}@avancerpi.local"
end

TEAM_DATA = [
  # Leadership (3)
  ["Akmal Waheed", "Founder / CEO", "leadership", 6],
  ["Sharadhi VK", "Project Manager", "leadership", 8],
  ["Tavneet Jaggi", "HR", "leadership", 6],

  # Product (9)
  ["Aditya Karun", "Product Dev", "product", 8],
  ["Abhiram Nagaraj", "Product Engineer", "product", 8],
  ["Arya Joshi", "Product Engineer", "product", 8],
  ["Deeba Shabreen", "Product Engineer", "product", 8],
  ["Dimpal Patel", "Frontend Engineer", "product", 8],
  ["Harshavardhan Peddinidi", "Fullstack Engineer", "product", 8],
  ["Supraja Shetty", "QA Engineer", "product", 7],
  ["Vamshika G D", "UI/UX Engineer", "product", 7],
  ["Zaib Fathima", "Product Engineer", "product", 8],

  # Infrastructure (10)
  ["Girish Kumar", "Infrastructure Lead", "infrastructure", 7],
  ["Ajit Kumar", "Network Engineer", "infrastructure", 8],
  ["Caysus Dilan Rodrigues", "Infra Engineer", "infrastructure", 8],
  ["Akram Khan", "Infra Engineer", "infrastructure", 8],
  ["Amit Kumar", "Infra Engineer", "infrastructure", 8],
  ["Chandan G", "Systems Engineer", "infrastructure", 8],
  ["Charan R", "Virtualization Engineer", "infrastructure", 8],
  ["Manjunath R", "Infra Engineer", "infrastructure", 8],
  ["Satish Iddalagi", "Infra Engineer", "infrastructure", 8],
  ["Wasim Akram", "Network & Infra", "infrastructure", 8],

  # Automation (9)
  ["Vishwanath Ghali", "Automation Lead", "automation", 7],
  ["Blessy M", "Automation Engineer", "automation", 8],
  ["Joel Rozario", "Automation Engineer", "automation", 8],
  ["Kapil Nila", "IaC Engineer", "automation", 8],
  ["Nithin Marrapu", "Automation Engineer", "automation", 8],
  ["Ritesh Yadav", "Python / Ansible Eng", "automation", 8],
  ["Sandeep MP", "Automation Engineer", "automation", 8],
  ["Sushil Varute", "DevOps Engineer", "automation", 8],
  ["Tayyab Sirkazi", "Automation Engineer", "automation", 8],

  # Cloud Native (9)
  ["Kunal Sankannavar", "Cloud Native Lead", "cloud_native", 7],
  ["Danish Soudagar", "Infra / Cloud Native", "cloud_native", 8],
  ["Faadil Khaleel", "Cloud Native Engineer", "cloud_native", 8],
  ["Junaid Elahi", "Kubernetes Engineer", "cloud_native", 8],
  ["Maaz Ahmed", "Cloud Native Engineer", "cloud_native", 8],
  ["Mohammed Simaan Aftab", "Platform Engineer", "cloud_native", 8],
  ["Shivam Rathi", "SRE / Cloud Native", "cloud_native", 8],
  ["Zainul Abedeen", "Cloud Engineer", "cloud_native", 8],
  ["Zaki AJ", "Cloud Native Engineer", "cloud_native", 8]
].freeze

PROJECT_SPECS = [
  ["Veloce — Migration Engine", "Zero-downtime workload migration automation suite.", "product", 14],
  ["Praxis — Intent Deploy", "Declarative blueprint engine for enterprise infra.", "product", 24],
  ["Allocent — Workforce OS", "Internal capacity, bench, and allocation platform.", "product", 30],
  ["Nutanix HCI Refresh", "AOS/AHV cluster upgrades across prod datacenters.", "infrastructure", 12],
  ["Multi-Site DR Failover", "Prism Central replication runbooks and cutover drill.", "infrastructure", 20],
  ["Terraform Module Hub", "Reusable hardened IaC blueprints for AWS & Nutanix.", "automation", 16],
  ["Ansible Patch Pipeline", "Automated OS patching with pre/post health checks.", "automation", 10],
  ["NKP Platform Rollout", "Enterprise Kubernetes clusters with GitOps ingress.", "cloud_native", 15],
  ["Observability Mesh", "OpenTelemetry tracing, Grafana SLOs, and alerting.", "cloud_native", 22],
  ["Q1 Security Audit", "Compliance review and RBAC hardening checklist.", "infrastructure", 40]
].freeze

TASK_SPECS = [
  # Veloce — Migration Engine
  ["Veloce — Migration Engine", "Aditya Karun", "Cutover wave scheduler API", "in_progress", "high", 3],
  ["Veloce — Migration Engine", "Abhiram Nagaraj", "VM pre-flight network validator", "todo", "high", 5],
  ["Veloce — Migration Engine", "Vamshika G D", "Live progress timeline UI", "completed", "medium", -2],
  ["Veloce — Migration Engine", "Supraja Shetty", "Regression suite for batch rollback", "todo", "medium", 8],

  # Praxis — Intent Deploy
  ["Praxis — Intent Deploy", "Harshavardhan Peddinidi", "Intent YAML schema parser", "completed", "high", -4],
  ["Praxis — Intent Deploy", "Dimpal Patel", "Visual topology preview canvas", "in_progress", "medium", 7],
  ["Praxis — Intent Deploy", "Arya Joshi", "Drift detection webhook alerts", "todo", "medium", 11],
  ["Praxis — Intent Deploy", nil, "Document customer CLI onboarding", "todo", "low", 16],

  # Allocent — Workforce OS
  ["Allocent — Workforce OS", "Deeba Shabreen", "Skill matrix filter endpoints", "in_progress", "medium", 9],
  ["Allocent — Workforce OS", "Zaib Fathima", "Leave calendar sync widget", "todo", "low", 18],
  ["Allocent — Workforce OS", "Tavneet Jaggi", "Review org designation mapping", "completed", "medium", -1],

  # Nutanix HCI Refresh
  ["Nutanix HCI Refresh", "Girish Kumar", "Approve Phase-2 AOS upgrade window", "todo", "high", 2],
  ["Nutanix HCI Refresh", "Girish Kumar", "Validate firmware compatibility matrix", "in_progress", "high", 3],
  ["Nutanix HCI Refresh", "Girish Kumar", "Sign off rack power audit report", "todo", "high", 4],
  ["Nutanix HCI Refresh", "Ajit Kumar", "Core switch VLAN trunk check", "in_progress", "high", 4],
  ["Nutanix HCI Refresh", "Caysus Dilan Rodrigues", "Snapshot backup verification", "completed", "medium", -3],
  ["Nutanix HCI Refresh", "Akram Khan", "Node health baseline capture", "completed", "low", -5],

  # Multi-Site DR Failover
  ["Multi-Site DR Failover", "Amit Kumar", "Prism Central protection policy sync", "in_progress", "high", 6],
  ["Multi-Site DR Failover", "Chandan G", "DNS TTL cutover rehearsal", "todo", "medium", 10],
  ["Multi-Site DR Failover", "Charan R", "AHV recovery plan dry-run", "completed", "high", -1],
  ["Multi-Site DR Failover", "Wasim Akram", "WAN throughput failover benchmark", "todo", "medium", 12],

  # Terraform Module Hub
  ["Terraform Module Hub", "Vishwanath Ghali", "Review VPC & subnet module v2", "in_progress", "high", 3],
  ["Terraform Module Hub", "Kapil Nila", "Add Checkov policy gates in CI", "todo", "high", 5],
  ["Terraform Module Hub", "Nithin Marrapu", "Publish Nutanix VM blueprint", "completed", "medium", -4],
  ["Terraform Module Hub", "Sandeep MP", "Remote state lock migration", "todo", "medium", 9],

  # Ansible Patch Pipeline
  ["Ansible Patch Pipeline", "Ritesh Yadav", "Zero-downtime rolling reboot role", "in_progress", "high", 2],
  ["Ansible Patch Pipeline", "Blessy M", "Post-patch service smoke checks", "completed", "medium", -2],
  ["Ansible Patch Pipeline", "Joel Rozario", "Slack summary notification hook", "todo", "low", 7],
  ["Ansible Patch Pipeline", "Sushil Varute", "Windows WinRM hardening playbook", "todo", "medium", 8],

  # NKP Platform Rollout
  ["NKP Platform Rollout", "Kunal Sankannavar", "ArgoCD multi-cluster RBAC setup", "in_progress", "high", 4],
  ["NKP Platform Rollout", "Danish Soudagar", "Cluster autoscaler node pools", "todo", "high", 6],
  ["NKP Platform Rollout", "Junaid Elahi", "Cert-manager wildcard TLS ingress", "completed", "high", -3],
  ["NKP Platform Rollout", "Faadil Khaleel", "NetworkPolicy east-west lockdown", "todo", "medium", 9],

  # Observability Mesh
  ["Observability Mesh", "Mohammed Simaan Aftab", "OpenTelemetry collector Helm chart", "in_progress", "medium", 7],
  ["Observability Mesh", "Shivam Rathi", "Grafana p99 latency SLO dashboards", "completed", "medium", -2],
  ["Observability Mesh", "Maaz Ahmed", "Alertmanager PagerDuty routing", "todo", "medium", 11],
  ["Observability Mesh", nil, "Define log retention tier policy", "todo", "low", 15]
].freeze

def backfill_members_and_activity!
  unless ProjectMember.exists?
    seen = Set.new
    records = []

    Task.where.not(assignee_id: nil).pluck(:project_id, :assignee_id).each do |proj_id, emp_id|
      pair = [proj_id.to_i, emp_id.to_i]
      next if seen.include?(pair)

      seen.add(pair)
      records << { project_id: pair[0], employee_id: pair[1], allocation_percent: 50, assigned_at: Time.now.utc }
    end

    pm = Employee.find_by(name: "Sharadhi VK")
    if pm
      Project.order(:id).limit(4).each do |proj|
        pair = [proj.id, pm.id]
        next if seen.include?(pair)

        seen.add(pair)
        records << { project_id: proj.id, employee_id: pm.id, allocation_percent: 25, assigned_at: Time.now.utc }
      end
    end

    ProjectMember.insert_all!(records) unless records.empty?
    puts "Backfilled #{records.length} project_members allocations."
  end

  unless ActivityLog.exists?
    now = Time.now.utc
    starter = [
      {
        event_type: "member_allocated",
        entity_type: "project",
        entity_id: Project.find_by(name: "Nutanix HCI Refresh")&.id,
        summary: "Allocated Girish Kumar (50%) to Nutanix HCI Refresh",
        created_at: now - 18.minutes
      },
      {
        event_type: "task_status",
        entity_type: "task",
        entity_id: Task.find_by(title: "Live progress timeline UI")&.id,
        summary: "Moved 'Live progress timeline UI' to Completed",
        created_at: now - 45.minutes
      },
      {
        event_type: "member_allocated",
        entity_type: "project",
        entity_id: Project.find_by(name: "NKP Platform Rollout")&.id,
        summary: "Allocated Kunal Sankannavar (50%) to NKP Platform Rollout",
        created_at: now - 2.hours
      },
      {
        event_type: "project_created",
        entity_type: "project",
        entity_id: Project.find_by(name: "Q1 Security Audit")&.id,
        summary: "Created project Q1 Security Audit",
        created_at: now - 5.hours
      },
      {
        event_type: "task_status",
        entity_type: "task",
        entity_id: Task.find_by(title: "Cutover wave scheduler API")&.id,
        summary: "Moved 'Cutover wave scheduler API' to In Progress",
        created_at: now - 8.hours
      }
    ]
    ActivityLog.insert_all!(starter)
    puts "Backfilled starter activity timeline."
  end
end

def backfill_users!
  existing_emails = User.pluck(:email).map(&:downcase).to_set
  now = Time.now.utc
  created = 0

  unless existing_emails.include?("admin@avancerpi.local")
    User.create!(
      email: "admin@avancerpi.local",
      name: "System Admin",
      password: "Admin@2026",
      role: "super_admin",
      employee_id: nil,
      is_active: true
    )
    existing_emails.add("admin@avancerpi.local")
    created += 1
  end

  exec_digest = BCrypt::Password.create("Avancer@2026").to_s
  member_digest = BCrypt::Password.create("Welcome@2026").to_s

  rows = []
  Employee.find_each do |emp|
    email = emp.email.downcase
    next if existing_emails.include?(email)

    role, digest =
      case emp.name
      when "Akmal Waheed", "Sharadhi VK" then ["admin", exec_digest]
      else ["member", member_digest]
      end

    rows << {
      email: email,
      name: emp.name,
      password_digest: digest,
      role: role,
      employee_id: emp.id,
      is_active: true,
      created_at: now
    }
    existing_emails.add(email)
  end

  if rows.any?
    User.insert_all!(rows)
    created += rows.length
  end
  puts "Backfilled #{created} user login accounts." if created > 0
end

unless Employee.exists?
  today = Date.today
  now = Time.now.utc

  ActiveRecord::Base.transaction do
    emp_map = {}
    TEAM_DATA.each do |name, role, vertical, cap|
      emp = Employee.create!(
        name: name,
        email: slug_email(name),
        role: role,
        vertical: vertical,
        capacity_limit: cap
      )
      emp_map[name] = emp
    end

    proj_map = {}
    default_owner_id = emp_map["Sharadhi VK"]&.id
    PROJECT_SPECS.each do |name, description, vertical, due_in|
      proj = Project.create!(
        name: name,
        description: description,
        vertical: vertical,
        status: "active",
        visibility: "public",
        owner_id: default_owner_id,
        due_date: today + due_in
      )
      proj_map[name] = proj
    end

    TASK_SPECS.each_with_index do |(proj_name, owner_name, title, status, priority, due_in), idx|
      Task.create!(
        project_id: proj_map.fetch(proj_name).id,
        assignee_id: owner_name ? emp_map.fetch(owner_name).id : nil,
        title: title,
        status: status,
        priority: priority,
        due_date: today + due_in,
        created_at: now - (20 - (idx % 18)).days - idx.hours,
        updated_at: now - (20 - (idx % 18)).days - idx.hours
      )
    end
  end

  puts "Seeded AvancerPI Solutions: #{TEAM_DATA.length} employees, #{PROJECT_SPECS.length} projects, #{TASK_SPECS.length} tasks."
end

backfill_members_and_activity!
backfill_users!
