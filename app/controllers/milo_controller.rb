class MiloController < ApplicationController
  before_action :require_preview_features!
  before_action :require_non_guest!
  before_action :prevent_caching
  before_action :verify_milo_user, except: :show

  # Traccar is contacted directly by the browser, only after the user supplies
  # its HTTPS URL and token. No credentials are proxied through Sure.
  content_security_policy only: :show do |policy|
    policy.connect_src :self, :https
  end

  rescue_from Milo::Store::Conflict, with: -> { head :conflict }
  rescue_from Milo::Document::Invalid, with: -> { head :unprocessable_entity }
  rescue_from ActiveRecord::RecordInvalid, with: -> { head :unprocessable_entity }
  rescue_from ActiveRecord::RecordNotFound, with: -> { head :not_found }

  def show
    manifest = JSON.parse(Rails.root.join("public/milo-assets/.vite/manifest.json").read)
    @bundle = manifest.fetch("index.html")
    render layout: false
  end

  def data
    render json: store.read
  end

  def update
    payload = params.require(:milo)
    raise Milo::Document::Invalid unless payload.is_a?(ActionController::Parameters) && payload[:data].is_a?(ActionController::Parameters)
    document = payload[:data].to_unsafe_h
    result = store.write(data: document, revision: payload[:revision], before_import: payload[:before_import] == true)
    render json: { revision: result.fetch(:revision) }
  end

  def recovery
    render json: { data: store.recovery }
  end

  def daybook
    account_id = request.post? ? params.require(:account_id) : params[:account_id]
    book = Milo::Daybook.new(Current.user, params[:date], account_id)
    if request.post?
      book.save!(params.permit(:target, :batch, rows: [ :area, :kind, :name, :cents, :settle ]))
    end
    render json: book.summary
  rescue Date::Error, Milo::Daybook::Invalid
    head :unprocessable_entity
  end

  def accounts
    render json: { accounts: Milo::TransactionCopy.accounts(Current.user).order(:name).select(:id, :name, :currency).as_json(only: [ :id, :name, :currency ]) }
  end

  def transactions
    render json: Milo::TransactionCopy.new(Current.user, params.require(:account_id)).call
  end

  private
    def store
      Milo::Store.new(Current.user)
    end

    def prevent_caching
      response.headers["Cache-Control"] = "no-store"
    end

    def verify_milo_user
      head :conflict unless request.headers["X-Milo-User"] == Current.user.id.to_s
    end
end
