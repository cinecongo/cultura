export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  auth: {
    Tables: {
      audit_log_entries: {
        Row: {
          created_at: string | null;
          id: string;
          instance_id: string | null;
          ip_address: string;
          payload: Json | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id: string;
          instance_id?: string | null;
          ip_address?: string;
          payload?: Json | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          instance_id?: string | null;
          ip_address?: string;
          payload?: Json | null;
        };
        Relationships: [];
      };
      custom_oauth_providers: {
        Row: {
          acceptable_client_ids: string[];
          attribute_mapping: NonNullable<Json>;
          authorization_params: NonNullable<Json>;
          authorization_url: string | null;
          cached_discovery: Json | null;
          client_assertion_audience: string | null;
          client_auth_method: string;
          client_id: string;
          client_secret: string;
          created_at: string;
          custom_claims_allowlist: string[];
          discovery_cached_at: string | null;
          discovery_url: string | null;
          email_optional: boolean;
          enabled: boolean;
          id: string;
          identifier: string;
          issuer: string | null;
          jwks_uri: string | null;
          name: string;
          pkce_enabled: boolean;
          provider_type: string;
          scopes: string[];
          skip_nonce_check: boolean;
          token_url: string | null;
          updated_at: string;
          userinfo_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          acceptable_client_ids?: string[];
          attribute_mapping?: NonNullable<Json>;
          authorization_params?: NonNullable<Json>;
          authorization_url?: string | null;
          cached_discovery?: Json | null;
          client_assertion_audience?: string | null;
          client_auth_method?: string;
          client_id: string;
          client_secret: string;
          created_at?: string;
          custom_claims_allowlist?: string[];
          discovery_cached_at?: string | null;
          discovery_url?: string | null;
          email_optional?: boolean;
          enabled?: boolean;
          id?: string;
          identifier: string;
          issuer?: string | null;
          jwks_uri?: string | null;
          name: string;
          pkce_enabled?: boolean;
          provider_type: string;
          scopes?: string[];
          skip_nonce_check?: boolean;
          token_url?: string | null;
          updated_at?: string;
          userinfo_url?: string | null;
        };
        Update: {
          acceptable_client_ids?: string[];
          attribute_mapping?: NonNullable<Json>;
          authorization_params?: NonNullable<Json>;
          authorization_url?: string | null;
          cached_discovery?: Json | null;
          client_assertion_audience?: string | null;
          client_auth_method?: string;
          client_id?: string;
          client_secret?: string;
          created_at?: string;
          custom_claims_allowlist?: string[];
          discovery_cached_at?: string | null;
          discovery_url?: string | null;
          email_optional?: boolean;
          enabled?: boolean;
          id?: string;
          identifier?: string;
          issuer?: string | null;
          jwks_uri?: string | null;
          name?: string;
          pkce_enabled?: boolean;
          provider_type?: string;
          scopes?: string[];
          skip_nonce_check?: boolean;
          token_url?: string | null;
          updated_at?: string;
          userinfo_url?: string | null;
        };
        Relationships: [];
      };
      flow_state: {
        Row: {
          auth_code: string | null;
          auth_code_issued_at: string | null;
          authentication_method: string;
          code_challenge: string | null;
          code_challenge_method: Database['auth']['Enums']['code_challenge_method'] | null;
          created_at: string | null;
          email_optional: boolean;
          id: string;
          invite_token: string | null;
          linking_target_id: string | null;
          oauth_client_state_id: string | null;
          provider_access_token: string | null;
          provider_refresh_token: string | null;
          provider_type: string;
          referrer: string | null;
          updated_at: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          auth_code?: string | null;
          auth_code_issued_at?: string | null;
          authentication_method: string;
          code_challenge?: string | null;
          code_challenge_method?: Database['auth']['Enums']['code_challenge_method'] | null;
          created_at?: string | null;
          email_optional?: boolean;
          id: string;
          invite_token?: string | null;
          linking_target_id?: string | null;
          oauth_client_state_id?: string | null;
          provider_access_token?: string | null;
          provider_refresh_token?: string | null;
          provider_type: string;
          referrer?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          auth_code?: string | null;
          auth_code_issued_at?: string | null;
          authentication_method?: string;
          code_challenge?: string | null;
          code_challenge_method?: Database['auth']['Enums']['code_challenge_method'] | null;
          created_at?: string | null;
          email_optional?: boolean;
          id?: string;
          invite_token?: string | null;
          linking_target_id?: string | null;
          oauth_client_state_id?: string | null;
          provider_access_token?: string | null;
          provider_refresh_token?: string | null;
          provider_type?: string;
          referrer?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      identities: {
        Row: {
          created_at: string | null;
          email: string | null;
          id: string;
          identity_data: NonNullable<Json>;
          last_sign_in_at: string | null;
          provider: string;
          provider_id: string;
          updated_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          email?: never;
          id?: string;
          identity_data: NonNullable<Json>;
          last_sign_in_at?: string | null;
          provider: string;
          provider_id: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          email?: never;
          id?: string;
          identity_data?: NonNullable<Json>;
          last_sign_in_at?: string | null;
          provider?: string;
          provider_id?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'identities_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      instances: {
        Row: {
          created_at: string | null;
          id: string;
          raw_base_config: string | null;
          updated_at: string | null;
          uuid: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id: string;
          raw_base_config?: string | null;
          updated_at?: string | null;
          uuid?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          raw_base_config?: string | null;
          updated_at?: string | null;
          uuid?: string | null;
        };
        Relationships: [];
      };
      mfa_amr_claims: {
        Row: {
          authentication_method: string;
          created_at: string;
          id: string;
          session_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          authentication_method: string;
          created_at: string;
          id: string;
          session_id: string;
          updated_at: string;
        };
        Update: {
          authentication_method?: string;
          created_at?: string;
          id?: string;
          session_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'mfa_amr_claims_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      mfa_challenges: {
        Row: {
          created_at: string;
          factor_id: string;
          id: string;
          ip_address: unknown;
          otp_code: string | null;
          verified_at: string | null;
          web_authn_session_data: Json | null;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          factor_id: string;
          id: string;
          ip_address: unknown;
          otp_code?: string | null;
          verified_at?: string | null;
          web_authn_session_data?: Json | null;
        };
        Update: {
          created_at?: string;
          factor_id?: string;
          id?: string;
          ip_address?: unknown;
          otp_code?: string | null;
          verified_at?: string | null;
          web_authn_session_data?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'mfa_challenges_auth_factor_id_fkey';
            columns: ['factor_id'];
            isOneToOne: false;
            referencedRelation: 'mfa_factors';
            referencedColumns: ['id'];
          },
        ];
      };
      mfa_factors: {
        Row: {
          created_at: string;
          factor_type: Database['auth']['Enums']['factor_type'];
          friendly_name: string | null;
          id: string;
          last_challenged_at: string | null;
          last_webauthn_challenge_data: Json | null;
          phone: string | null;
          secret: string | null;
          status: Database['auth']['Enums']['factor_status'];
          updated_at: string;
          user_id: string;
          web_authn_aaguid: string | null;
          web_authn_credential: Json | null;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          factor_type: Database['auth']['Enums']['factor_type'];
          friendly_name?: string | null;
          id: string;
          last_challenged_at?: string | null;
          last_webauthn_challenge_data?: Json | null;
          phone?: string | null;
          secret?: string | null;
          status: Database['auth']['Enums']['factor_status'];
          updated_at: string;
          user_id: string;
          web_authn_aaguid?: string | null;
          web_authn_credential?: Json | null;
        };
        Update: {
          created_at?: string;
          factor_type?: Database['auth']['Enums']['factor_type'];
          friendly_name?: string | null;
          id?: string;
          last_challenged_at?: string | null;
          last_webauthn_challenge_data?: Json | null;
          phone?: string | null;
          secret?: string | null;
          status?: Database['auth']['Enums']['factor_status'];
          updated_at?: string;
          user_id?: string;
          web_authn_aaguid?: string | null;
          web_authn_credential?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'mfa_factors_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      mfa_recovery_code_sets: {
        Row: {
          created_at: string;
          failed_verification_count: number;
          id: string;
          mfa_factor_id: string;
          updated_at: string;
          user_id: string;
          verification_locked_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          failed_verification_count?: number;
          id: string;
          mfa_factor_id: string;
          updated_at?: string;
          user_id: string;
          verification_locked_until?: string | null;
        };
        Update: {
          created_at?: string;
          failed_verification_count?: number;
          id?: string;
          mfa_factor_id?: string;
          updated_at?: string;
          user_id?: string;
          verification_locked_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'mfa_recovery_code_sets_mfa_factor_id_fkey';
            columns: ['mfa_factor_id'];
            isOneToOne: true;
            referencedRelation: 'mfa_factors';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'mfa_recovery_code_sets_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      mfa_recovery_codes: {
        Row: {
          code_hash: string;
          consumed_at: string | null;
          created_at: string;
          id: string;
          mfa_recovery_code_set_id: string;
        };
        ComputedFields: never;
        Insert: {
          code_hash: string;
          consumed_at?: string | null;
          created_at?: string;
          id: string;
          mfa_recovery_code_set_id: string;
        };
        Update: {
          code_hash?: string;
          consumed_at?: string | null;
          created_at?: string;
          id?: string;
          mfa_recovery_code_set_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'mfa_recovery_codes_mfa_recovery_code_set_id_fkey';
            columns: ['mfa_recovery_code_set_id'];
            isOneToOne: false;
            referencedRelation: 'mfa_recovery_code_sets';
            referencedColumns: ['id'];
          },
        ];
      };
      oauth_authorizations: {
        Row: {
          approved_at: string | null;
          authorization_code: string | null;
          authorization_id: string;
          client_id: string;
          code_challenge: string | null;
          code_challenge_method: Database['auth']['Enums']['code_challenge_method'] | null;
          created_at: string;
          expires_at: string;
          id: string;
          nonce: string | null;
          redirect_uri: string;
          resource: string | null;
          response_type: Database['auth']['Enums']['oauth_response_type'];
          scope: string;
          state: string | null;
          status: Database['auth']['Enums']['oauth_authorization_status'];
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          authorization_code?: string | null;
          authorization_id: string;
          client_id: string;
          code_challenge?: string | null;
          code_challenge_method?: Database['auth']['Enums']['code_challenge_method'] | null;
          created_at?: string;
          expires_at?: string;
          id: string;
          nonce?: string | null;
          redirect_uri: string;
          resource?: string | null;
          response_type?: Database['auth']['Enums']['oauth_response_type'];
          scope: string;
          state?: string | null;
          status?: Database['auth']['Enums']['oauth_authorization_status'];
          user_id?: string | null;
        };
        Update: {
          approved_at?: string | null;
          authorization_code?: string | null;
          authorization_id?: string;
          client_id?: string;
          code_challenge?: string | null;
          code_challenge_method?: Database['auth']['Enums']['code_challenge_method'] | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          nonce?: string | null;
          redirect_uri?: string;
          resource?: string | null;
          response_type?: Database['auth']['Enums']['oauth_response_type'];
          scope?: string;
          state?: string | null;
          status?: Database['auth']['Enums']['oauth_authorization_status'];
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'oauth_authorizations_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'oauth_clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'oauth_authorizations_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      oauth_client_states: {
        Row: {
          code_verifier: string | null;
          created_at: string;
          id: string;
          provider_type: string;
        };
        ComputedFields: never;
        Insert: {
          code_verifier?: string | null;
          created_at: string;
          id: string;
          provider_type: string;
        };
        Update: {
          code_verifier?: string | null;
          created_at?: string;
          id?: string;
          provider_type?: string;
        };
        Relationships: [];
      };
      oauth_clients: {
        Row: {
          client_name: string | null;
          client_secret_hash: string | null;
          client_type: Database['auth']['Enums']['oauth_client_type'];
          client_uri: string | null;
          created_at: string;
          deleted_at: string | null;
          grant_types: string;
          id: string;
          logo_uri: string | null;
          redirect_uris: string;
          registration_type: Database['auth']['Enums']['oauth_registration_type'];
          token_endpoint_auth_method: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          client_name?: string | null;
          client_secret_hash?: string | null;
          client_type?: Database['auth']['Enums']['oauth_client_type'];
          client_uri?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          grant_types: string;
          id: string;
          logo_uri?: string | null;
          redirect_uris: string;
          registration_type: Database['auth']['Enums']['oauth_registration_type'];
          token_endpoint_auth_method: string;
          updated_at?: string;
        };
        Update: {
          client_name?: string | null;
          client_secret_hash?: string | null;
          client_type?: Database['auth']['Enums']['oauth_client_type'];
          client_uri?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          grant_types?: string;
          id?: string;
          logo_uri?: string | null;
          redirect_uris?: string;
          registration_type?: Database['auth']['Enums']['oauth_registration_type'];
          token_endpoint_auth_method?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      oauth_consents: {
        Row: {
          client_id: string;
          granted_at: string;
          id: string;
          revoked_at: string | null;
          scopes: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          granted_at?: string;
          id: string;
          revoked_at?: string | null;
          scopes: string;
          user_id: string;
        };
        Update: {
          client_id?: string;
          granted_at?: string;
          id?: string;
          revoked_at?: string | null;
          scopes?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'oauth_consents_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'oauth_clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'oauth_consents_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      one_time_tokens: {
        Row: {
          created_at: string;
          expires_at: string | null;
          id: string;
          link_token_hash: string | null;
          relates_to: string;
          token_hash: string;
          token_type: Database['auth']['Enums']['one_time_token_type'];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          id: string;
          link_token_hash?: string | null;
          relates_to: string;
          token_hash: string;
          token_type: Database['auth']['Enums']['one_time_token_type'];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          link_token_hash?: string | null;
          relates_to?: string;
          token_hash?: string;
          token_type?: Database['auth']['Enums']['one_time_token_type'];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'one_time_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      refresh_tokens: {
        Row: {
          created_at: string | null;
          id: number;
          instance_id: string | null;
          parent: string | null;
          revoked: boolean | null;
          session_id: string | null;
          token: string | null;
          updated_at: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: number;
          instance_id?: string | null;
          parent?: string | null;
          revoked?: boolean | null;
          session_id?: string | null;
          token?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: number;
          instance_id?: string | null;
          parent?: string | null;
          revoked?: boolean | null;
          session_id?: string | null;
          token?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'refresh_tokens_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      saml_providers: {
        Row: {
          attribute_mapping: Json | null;
          created_at: string | null;
          dedicated_scope: boolean | null;
          entity_id: string;
          id: string;
          metadata_url: string | null;
          metadata_xml: string;
          name_id_format: string | null;
          sso_provider_id: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attribute_mapping?: Json | null;
          created_at?: string | null;
          dedicated_scope?: boolean | null;
          entity_id: string;
          id: string;
          metadata_url?: string | null;
          metadata_xml: string;
          name_id_format?: string | null;
          sso_provider_id: string;
          updated_at?: string | null;
        };
        Update: {
          attribute_mapping?: Json | null;
          created_at?: string | null;
          dedicated_scope?: boolean | null;
          entity_id?: string;
          id?: string;
          metadata_url?: string | null;
          metadata_xml?: string;
          name_id_format?: string | null;
          sso_provider_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'saml_providers_sso_provider_id_fkey';
            columns: ['sso_provider_id'];
            isOneToOne: false;
            referencedRelation: 'sso_providers';
            referencedColumns: ['id'];
          },
        ];
      };
      saml_relay_states: {
        Row: {
          created_at: string | null;
          flow_state_id: string | null;
          for_email: string | null;
          id: string;
          redirect_to: string | null;
          request_id: string;
          sso_provider_id: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          flow_state_id?: string | null;
          for_email?: string | null;
          id: string;
          redirect_to?: string | null;
          request_id: string;
          sso_provider_id: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          flow_state_id?: string | null;
          for_email?: string | null;
          id?: string;
          redirect_to?: string | null;
          request_id?: string;
          sso_provider_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'saml_relay_states_flow_state_id_fkey';
            columns: ['flow_state_id'];
            isOneToOne: false;
            referencedRelation: 'flow_state';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'saml_relay_states_sso_provider_id_fkey';
            columns: ['sso_provider_id'];
            isOneToOne: false;
            referencedRelation: 'sso_providers';
            referencedColumns: ['id'];
          },
        ];
      };
      schema_migrations: {
        Row: {
          version: string;
        };
        ComputedFields: never;
        Insert: {
          version: string;
        };
        Update: {
          version?: string;
        };
        Relationships: [];
      };
      scim_tokens: {
        Row: {
          created_at: string;
          expires_at: string | null;
          id: string;
          last_used_at: string | null;
          prefix: string;
          revoked_at: string | null;
          sso_provider_id: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          id: string;
          last_used_at?: string | null;
          prefix: string;
          revoked_at?: string | null;
          sso_provider_id: string;
          token_hash: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          last_used_at?: string | null;
          prefix?: string;
          revoked_at?: string | null;
          sso_provider_id?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'scim_tokens_sso_provider_id_fkey';
            columns: ['sso_provider_id'];
            isOneToOne: false;
            referencedRelation: 'sso_providers';
            referencedColumns: ['id'];
          },
        ];
      };
      scim_users: {
        Row: {
          active: boolean;
          created_at: string;
          deleted_at: string | null;
          external_id: string | null;
          id: string;
          resource: NonNullable<Json>;
          sso_provider_id: string;
          updated_at: string;
          user_id: string | null;
          user_name: string;
        };
        ComputedFields: never;
        Insert: {
          active?: never;
          created_at?: string;
          deleted_at?: string | null;
          external_id?: never;
          id: string;
          resource: NonNullable<Json>;
          sso_provider_id: string;
          updated_at?: string;
          user_id?: string | null;
          user_name?: never;
        };
        Update: {
          active?: never;
          created_at?: string;
          deleted_at?: string | null;
          external_id?: never;
          id?: string;
          resource?: NonNullable<Json>;
          sso_provider_id?: string;
          updated_at?: string;
          user_id?: string | null;
          user_name?: never;
        };
        Relationships: [
          {
            foreignKeyName: 'scim_users_sso_provider_id_fkey';
            columns: ['sso_provider_id'];
            isOneToOne: false;
            referencedRelation: 'sso_providers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'scim_users_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      sessions: {
        Row: {
          aal: Database['auth']['Enums']['aal_level'] | null;
          created_at: string | null;
          factor_id: string | null;
          id: string;
          ip: unknown;
          not_after: string | null;
          oauth_client_id: string | null;
          refresh_token_counter: number | null;
          refresh_token_hmac_key: string | null;
          refreshed_at: string | null;
          scopes: string | null;
          tag: string | null;
          updated_at: string | null;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          aal?: Database['auth']['Enums']['aal_level'] | null;
          created_at?: string | null;
          factor_id?: string | null;
          id: string;
          ip?: unknown;
          not_after?: string | null;
          oauth_client_id?: string | null;
          refresh_token_counter?: number | null;
          refresh_token_hmac_key?: string | null;
          refreshed_at?: string | null;
          scopes?: string | null;
          tag?: string | null;
          updated_at?: string | null;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          aal?: Database['auth']['Enums']['aal_level'] | null;
          created_at?: string | null;
          factor_id?: string | null;
          id?: string;
          ip?: unknown;
          not_after?: string | null;
          oauth_client_id?: string | null;
          refresh_token_counter?: number | null;
          refresh_token_hmac_key?: string | null;
          refreshed_at?: string | null;
          scopes?: string | null;
          tag?: string | null;
          updated_at?: string | null;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sessions_oauth_client_id_fkey';
            columns: ['oauth_client_id'];
            isOneToOne: false;
            referencedRelation: 'oauth_clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sessions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      sso_domains: {
        Row: {
          created_at: string | null;
          domain: string;
          id: string;
          sso_provider_id: string;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          domain: string;
          id: string;
          sso_provider_id: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          domain?: string;
          id?: string;
          sso_provider_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sso_domains_sso_provider_id_fkey';
            columns: ['sso_provider_id'];
            isOneToOne: false;
            referencedRelation: 'sso_providers';
            referencedColumns: ['id'];
          },
        ];
      };
      sso_providers: {
        Row: {
          created_at: string | null;
          disabled: boolean | null;
          id: string;
          resource_id: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          disabled?: boolean | null;
          id: string;
          resource_id?: string | null;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          disabled?: boolean | null;
          id?: string;
          resource_id?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      users: {
        Row: {
          aud: string | null;
          banned_until: string | null;
          confirmation_sent_at: string | null;
          confirmation_token: string | null;
          confirmed_at: string | null;
          created_at: string | null;
          deleted_at: string | null;
          email: string | null;
          email_change: string | null;
          email_change_confirm_status: number | null;
          email_change_sent_at: string | null;
          email_change_token_current: string | null;
          email_change_token_new: string | null;
          email_confirmed_at: string | null;
          encrypted_password: string | null;
          id: string;
          instance_id: string | null;
          invited_at: string | null;
          is_anonymous: boolean;
          is_sso_user: boolean;
          is_super_admin: boolean | null;
          last_sign_in_at: string | null;
          phone: string | null;
          phone_change: string | null;
          phone_change_sent_at: string | null;
          phone_change_token: string | null;
          phone_confirmed_at: string | null;
          raw_app_meta_data: Json | null;
          raw_user_meta_data: Json | null;
          reauthentication_sent_at: string | null;
          reauthentication_token: string | null;
          recovery_sent_at: string | null;
          recovery_token: string | null;
          role: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          aud?: string | null;
          banned_until?: string | null;
          confirmation_sent_at?: string | null;
          confirmation_token?: string | null;
          confirmed_at?: never;
          created_at?: string | null;
          deleted_at?: string | null;
          email?: string | null;
          email_change?: string | null;
          email_change_confirm_status?: number | null;
          email_change_sent_at?: string | null;
          email_change_token_current?: string | null;
          email_change_token_new?: string | null;
          email_confirmed_at?: string | null;
          encrypted_password?: string | null;
          id: string;
          instance_id?: string | null;
          invited_at?: string | null;
          is_anonymous?: boolean;
          is_sso_user?: boolean;
          is_super_admin?: boolean | null;
          last_sign_in_at?: string | null;
          phone?: string | null;
          phone_change?: string | null;
          phone_change_sent_at?: string | null;
          phone_change_token?: string | null;
          phone_confirmed_at?: string | null;
          raw_app_meta_data?: Json | null;
          raw_user_meta_data?: Json | null;
          reauthentication_sent_at?: string | null;
          reauthentication_token?: string | null;
          recovery_sent_at?: string | null;
          recovery_token?: string | null;
          role?: string | null;
          updated_at?: string | null;
        };
        Update: {
          aud?: string | null;
          banned_until?: string | null;
          confirmation_sent_at?: string | null;
          confirmation_token?: string | null;
          confirmed_at?: never;
          created_at?: string | null;
          deleted_at?: string | null;
          email?: string | null;
          email_change?: string | null;
          email_change_confirm_status?: number | null;
          email_change_sent_at?: string | null;
          email_change_token_current?: string | null;
          email_change_token_new?: string | null;
          email_confirmed_at?: string | null;
          encrypted_password?: string | null;
          id?: string;
          instance_id?: string | null;
          invited_at?: string | null;
          is_anonymous?: boolean;
          is_sso_user?: boolean;
          is_super_admin?: boolean | null;
          last_sign_in_at?: string | null;
          phone?: string | null;
          phone_change?: string | null;
          phone_change_sent_at?: string | null;
          phone_change_token?: string | null;
          phone_confirmed_at?: string | null;
          raw_app_meta_data?: Json | null;
          raw_user_meta_data?: Json | null;
          reauthentication_sent_at?: string | null;
          reauthentication_token?: string | null;
          recovery_sent_at?: string | null;
          recovery_token?: string | null;
          role?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      webauthn_challenges: {
        Row: {
          challenge_type: string;
          created_at: string;
          expires_at: string;
          id: string;
          session_data: NonNullable<Json>;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          challenge_type: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          session_data: NonNullable<Json>;
          user_id?: string | null;
        };
        Update: {
          challenge_type?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          session_data?: NonNullable<Json>;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'webauthn_challenges_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      webauthn_credentials: {
        Row: {
          aaguid: string | null;
          attestation_type: string;
          backed_up: boolean;
          backup_eligible: boolean;
          created_at: string;
          credential_id: string;
          friendly_name: string;
          id: string;
          last_used_at: string | null;
          public_key: string;
          sign_count: number;
          transports: NonNullable<Json>;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          aaguid?: string | null;
          attestation_type?: string;
          backed_up?: boolean;
          backup_eligible?: boolean;
          created_at?: string;
          credential_id: string;
          friendly_name?: string;
          id?: string;
          last_used_at?: string | null;
          public_key: string;
          sign_count?: number;
          transports?: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          aaguid?: string | null;
          attestation_type?: string;
          backed_up?: boolean;
          backup_eligible?: boolean;
          created_at?: string;
          credential_id?: string;
          friendly_name?: string;
          id?: string;
          last_used_at?: string | null;
          public_key?: string;
          sign_count?: number;
          transports?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'webauthn_credentials_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      email: { Args: Record<PropertyKey, never>; Returns: string };
      jwt: { Args: Record<PropertyKey, never>; Returns: Json };
      role: { Args: Record<PropertyKey, never>; Returns: string };
      uid: { Args: Record<PropertyKey, never>; Returns: string };
    };
    Enums: {
      aal_level: 'aal1' | 'aal2' | 'aal3';
      code_challenge_method: 's256' | 'plain';
      factor_status: 'unverified' | 'verified';
      factor_type: 'totp' | 'webauthn' | 'phone' | 'recovery_code';
      oauth_authorization_status: 'pending' | 'approved' | 'denied' | 'expired';
      oauth_client_type: 'public' | 'confidential';
      oauth_registration_type: 'dynamic' | 'manual';
      oauth_response_type: 'code';
      one_time_token_type:
        | 'confirmation_token'
        | 'reauthentication_token'
        | 'recovery_token'
        | 'email_change_token_new'
        | 'email_change_token_current'
        | 'phone_change_token';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      acteurs_culturels: {
        Row: {
          bio: string | null;
          commune: string | null;
          created_at: string;
          cree_par: string | null;
          email_contact: string | null;
          genre: string | null;
          id: string;
          liens: Json | null;
          nom: string;
          photo: string | null;
          source_url: string | null;
          statut_fiche: string;
          telephone: string | null;
          type: string;
          user_id: string | null;
          verified: boolean | null;
          verified_at: string | null;
          verified_by: string | null;
          ville: string | null;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          commune?: string | null;
          created_at?: string;
          cree_par?: string | null;
          email_contact?: string | null;
          genre?: string | null;
          id: string;
          liens?: Json | null;
          nom: string;
          photo?: string | null;
          source_url?: string | null;
          statut_fiche?: string;
          telephone?: string | null;
          type: string;
          user_id?: string | null;
          verified?: boolean | null;
          verified_at?: string | null;
          verified_by?: string | null;
          ville?: string | null;
        };
        Update: {
          bio?: string | null;
          commune?: string | null;
          created_at?: string;
          cree_par?: string | null;
          email_contact?: string | null;
          genre?: string | null;
          id?: string;
          liens?: Json | null;
          nom?: string;
          photo?: string | null;
          source_url?: string | null;
          statut_fiche?: string;
          telephone?: string | null;
          type?: string;
          user_id?: string | null;
          verified?: boolean | null;
          verified_at?: string | null;
          verified_by?: string | null;
          ville?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'acteurs_culturels_cree_par_fkey';
            columns: ['cree_par'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'acteurs_culturels_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'acteurs_culturels_verified_by_fkey';
            columns: ['verified_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      annonces: {
        Row: {
          acteur_id: string;
          categorie_id: string | null;
          contenu: string | null;
          created_at: string;
          donnees: Json | null;
          format: string | null;
          id: string;
          image: string | null;
          langue: string;
          origine: string;
          published_at: string | null;
          slug: string | null;
          source_url: string | null;
          spotify_url: string | null;
          statut: string;
          titre: string;
          updated_at: string;
          youtube_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          acteur_id: string;
          categorie_id?: string | null;
          contenu?: string | null;
          created_at?: string;
          donnees?: Json | null;
          format?: string | null;
          id: string;
          image?: string | null;
          langue?: string;
          origine?: string;
          published_at?: string | null;
          slug?: string | null;
          source_url?: string | null;
          spotify_url?: string | null;
          statut?: string;
          titre: string;
          updated_at?: string;
          youtube_url?: string | null;
        };
        Update: {
          acteur_id?: string;
          categorie_id?: string | null;
          contenu?: string | null;
          created_at?: string;
          donnees?: Json | null;
          format?: string | null;
          id?: string;
          image?: string | null;
          langue?: string;
          origine?: string;
          published_at?: string | null;
          slug?: string | null;
          source_url?: string | null;
          spotify_url?: string | null;
          statut?: string;
          titre?: string;
          updated_at?: string;
          youtube_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'annonces_acteur_id_fkey';
            columns: ['acteur_id'];
            isOneToOne: false;
            referencedRelation: 'acteurs_culturels';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'annonces_categorie_id_fkey';
            columns: ['categorie_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      auth_rate_limits: {
        Row: {
          hits: number;
          key: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          hits?: number;
          key: string;
          window_start?: string;
        };
        Update: {
          hits?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          nom: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          nom: string;
        };
        Update: {
          id?: string;
          nom?: string;
        };
        Relationships: [];
      };
      clicks: {
        Row: {
          annonce_id: string | null;
          cible: string | null;
          created_at: string;
          event_id: string | null;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          annonce_id?: string | null;
          cible?: string | null;
          created_at?: string;
          event_id?: string | null;
          id: string;
        };
        Update: {
          annonce_id?: string | null;
          cible?: string | null;
          created_at?: string;
          event_id?: string | null;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'clicks_annonce_id_fkey';
            columns: ['annonce_id'];
            isOneToOne: false;
            referencedRelation: 'annonces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clicks_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      communes: {
        Row: {
          nom: string;
        };
        ComputedFields: never;
        Insert: {
          nom: string;
        };
        Update: {
          nom?: string;
        };
        Relationships: [];
      };
      demandes_retrait: {
        Row: {
          contact: string | null;
          content_id: string;
          content_type: string | null;
          created_at: string;
          id: string;
          message: string | null;
          statut: string | null;
        };
        ComputedFields: never;
        Insert: {
          contact?: string | null;
          content_id: string;
          content_type?: string | null;
          created_at?: string;
          id: string;
          message?: string | null;
          statut?: string | null;
        };
        Update: {
          contact?: string | null;
          content_id?: string;
          content_type?: string | null;
          created_at?: string;
          id?: string;
          message?: string | null;
          statut?: string | null;
        };
        Relationships: [];
      };
      events: {
        Row: {
          acteur_id: string | null;
          annule: boolean | null;
          categorie_id: string;
          commune: string;
          contact: string | null;
          created_at: string;
          date_event: string;
          date_fin: string | null;
          description: string | null;
          gratuit: boolean;
          id: string;
          image: string | null;
          langue: string;
          lieu: string | null;
          origine: string;
          prix: string | null;
          prix_kz: number;
          quartier: string | null;
          slug: string | null;
          source_url: string | null;
          statut: string;
          titre: string;
          updated_at: string;
          ville: string;
        };
        ComputedFields: never;
        Insert: {
          acteur_id?: string | null;
          annule?: boolean | null;
          categorie_id: string;
          commune: string;
          contact?: string | null;
          created_at?: string;
          date_event: string;
          date_fin?: string | null;
          description?: string | null;
          gratuit?: boolean;
          id: string;
          image?: string | null;
          langue?: string;
          lieu?: string | null;
          origine?: string;
          prix?: string | null;
          prix_kz?: number;
          quartier?: string | null;
          slug?: string | null;
          source_url?: string | null;
          statut?: string;
          titre: string;
          updated_at?: string;
          ville: string;
        };
        Update: {
          acteur_id?: string | null;
          annule?: boolean | null;
          categorie_id?: string;
          commune?: string;
          contact?: string | null;
          created_at?: string;
          date_event?: string;
          date_fin?: string | null;
          description?: string | null;
          gratuit?: boolean;
          id?: string;
          image?: string | null;
          langue?: string;
          lieu?: string | null;
          origine?: string;
          prix?: string | null;
          prix_kz?: number;
          quartier?: string | null;
          slug?: string | null;
          source_url?: string | null;
          statut?: string;
          titre?: string;
          updated_at?: string;
          ville?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'events_acteur_id_fkey';
            columns: ['acteur_id'];
            isOneToOne: false;
            referencedRelation: 'acteurs_culturels';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_categorie_id_fkey';
            columns: ['categorie_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      events_acteurs: {
        Row: {
          acteur_id: string;
          event_id: string;
        };
        ComputedFields: never;
        Insert: {
          acteur_id: string;
          event_id: string;
        };
        Update: {
          acteur_id?: string;
          event_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'events_acteurs_acteur_id_fkey';
            columns: ['acteur_id'];
            isOneToOne: false;
            referencedRelation: 'acteurs_culturels';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_acteurs_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      favorites: {
        Row: {
          annonce_id: string | null;
          created_at: string;
          event_id: string | null;
          id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          annonce_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          id: string;
          user_id?: string | null;
        };
        Update: {
          annonce_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'favorites_annonce_id_fkey';
            columns: ['annonce_id'];
            isOneToOne: false;
            referencedRelation: 'annonces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'favorites_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'favorites_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      likes: {
        Row: {
          annonce_id: string | null;
          created_at: string;
          event_id: string | null;
          id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          annonce_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          id: string;
          user_id?: string | null;
        };
        Update: {
          annonce_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'likes_annonce_id_fkey';
            columns: ['annonce_id'];
            isOneToOne: false;
            referencedRelation: 'annonces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'likes_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'likes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      moderation_log: {
        Row: {
          action: string | null;
          admin_id: string | null;
          content_id: string;
          content_type: string | null;
          created_at: string;
          id: string;
          raison: string | null;
        };
        ComputedFields: never;
        Insert: {
          action?: string | null;
          admin_id?: string | null;
          content_id: string;
          content_type?: string | null;
          created_at?: string;
          id: string;
          raison?: string | null;
        };
        Update: {
          action?: string | null;
          admin_id?: string | null;
          content_id?: string;
          content_type?: string | null;
          created_at?: string;
          id?: string;
          raison?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'moderation_log_admin_id_fkey';
            columns: ['admin_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      revendications_fiches: {
        Row: {
          acteur_id: string | null;
          created_at: string;
          id: string;
          preuve: string | null;
          statut: string | null;
          traite_par: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          acteur_id?: string | null;
          created_at?: string;
          id: string;
          preuve?: string | null;
          statut?: string | null;
          traite_par?: string | null;
          user_id?: string | null;
        };
        Update: {
          acteur_id?: string | null;
          created_at?: string;
          id?: string;
          preuve?: string | null;
          statut?: string | null;
          traite_par?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'revendications_fiches_acteur_id_fkey';
            columns: ['acteur_id'];
            isOneToOne: false;
            referencedRelation: 'acteurs_culturels';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'revendications_fiches_traite_par_fkey';
            columns: ['traite_par'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'revendications_fiches_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      shares: {
        Row: {
          annonce_id: string | null;
          canal: string | null;
          created_at: string;
          event_id: string | null;
          id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          annonce_id?: string | null;
          canal?: string | null;
          created_at?: string;
          event_id?: string | null;
          id: string;
          user_id?: string | null;
        };
        Update: {
          annonce_id?: string | null;
          canal?: string | null;
          created_at?: string;
          event_id?: string | null;
          id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'shares_annonce_id_fkey';
            columns: ['annonce_id'];
            isOneToOne: false;
            referencedRelation: 'annonces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shares_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shares_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      signalements: {
        Row: {
          annonce_id: string | null;
          created_at: string;
          event_id: string | null;
          id: string;
          motif: string;
          statut: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          annonce_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          id: string;
          motif: string;
          statut?: string;
          user_id?: string | null;
        };
        Update: {
          annonce_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          id?: string;
          motif?: string;
          statut?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'signalements_annonce_id_fkey';
            columns: ['annonce_id'];
            isOneToOne: false;
            referencedRelation: 'annonces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'signalements_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'signalements_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      users: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          langue_preferee: string;
          nom: string;
          photo: string | null;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          id: string;
          langue_preferee?: string;
          nom: string;
          photo?: string | null;
          role?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          langue_preferee?: string;
          nom?: string;
          photo?: string | null;
          role?: string;
        };
        Relationships: [];
      };
      views: {
        Row: {
          annonce_id: string | null;
          event_id: string | null;
          id: string;
          session_id: string | null;
          user_id: string | null;
          viewed_at: string;
        };
        ComputedFields: never;
        Insert: {
          annonce_id?: string | null;
          event_id?: string | null;
          id: string;
          session_id?: string | null;
          user_id?: string | null;
          viewed_at?: string;
        };
        Update: {
          annonce_id?: string | null;
          event_id?: string | null;
          id?: string;
          session_id?: string | null;
          user_id?: string | null;
          viewed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'views_annonce_id_fkey';
            columns: ['annonce_id'];
            isOneToOne: false;
            referencedRelation: 'annonces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'views_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'views_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      villes: {
        Row: {
          nom: string;
        };
        ComputedFields: never;
        Insert: {
          nom: string;
        };
        Update: {
          nom?: string;
        };
        Relationships: [];
      };
      villes_suivies: {
        Row: {
          created_at: string;
          id: string;
          user_id: string | null;
          ville: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          user_id?: string | null;
          ville: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_id?: string | null;
          ville?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'villes_suivies_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      vues_quotidiennes: {
        Row: {
          annonce_id: string | null;
          event_id: string | null;
          jour: string;
          total: number;
        };
        ComputedFields: never;
        Insert: {
          annonce_id?: string | null;
          event_id?: string | null;
          jour: string;
          total: number;
        };
        Update: {
          annonce_id?: string | null;
          event_id?: string | null;
          jour?: string;
          total?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'vues_quotidiennes_annonce_id_fkey';
            columns: ['annonce_id'];
            isOneToOne: false;
            referencedRelation: 'annonces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vues_quotidiennes_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_actor_profile: {
        Args: {
          p_bio?: string;
          p_commune?: string;
          p_email_contact?: string;
          p_genre?: string;
          p_liens?: Json;
          p_nom: string;
          p_photo?: string;
          p_telephone?: string;
          p_type: string;
          p_ville: string;
        };
        Returns: string;
      };
      create_annonce: {
        Args: {
          p_categorie_id?: string;
          p_contenu: string;
          p_donnees: Json;
          p_format: string;
          p_langue: string;
          p_spotify_url?: string;
          p_titre: string;
          p_youtube_url?: string;
        };
        Returns: string;
      };
      create_evenement: {
        Args: {
          p_categorie_id: string;
          p_commune: string;
          p_contact: string;
          p_date_event: string;
          p_date_fin: string;
          p_description: string;
          p_gratuit: boolean;
          p_langue: string;
          p_lieu: string;
          p_prix: string;
          p_prix_kz: number;
          p_quartier: string;
          p_titre: string;
          p_ville: string;
        };
        Returns: string;
      };
      create_signalement: {
        Args: {
          p_annonce_id: string | null;
          p_event_id: string | null;
          p_motif: string;
          p_user_id: string | null;
        };
        Returns: string;
      };
      cultura_actor_rpc_owner: { Args: Record<PropertyKey, never>; Returns: unknown };
      cultura_annonce_rate_limit: { Args: { p_uid?: string }; Returns: boolean };
      cultura_auth_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number };
        Returns: boolean;
      };
      cultura_delete_account_data: {
        Args: { p_email: string; p_user_id: string };
        Returns: undefined;
      };
      cultura_event_rate_limit: { Args: { p_uid?: string }; Returns: boolean };
      cultura_is_acteur: { Args: { uid?: string }; Returns: boolean };
      cultura_is_admin: { Args: { uid?: string }; Returns: boolean };
      cultura_is_editor: { Args: { uid?: string }; Returns: boolean };
      find_similar_events: {
        Args: { p_date_event: string; p_lieu: string; p_titre: string };
        Returns: {
          date_event: string;
          id: string;
          titre: string;
          ville: string;
        }[];
      };
      moderate_content: {
        Args: {
          p_action: string;
          p_content_id: string;
          p_content_type: string;
          p_motif?: string;
        };
        Returns: string;
      };
      set_actor_verified: {
        Args: {
          p_actor_id: string;
          p_verified: boolean;
          p_motif?: string;
        };
        Returns: string;
      };
      traiter_signalement: {
        Args: { p_signalement_id: string; p_motif: string };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  auth: {
    Enums: {
      aal_level: ['aal1', 'aal2', 'aal3'],
      code_challenge_method: ['s256', 'plain'],
      factor_status: ['unverified', 'verified'],
      factor_type: ['totp', 'webauthn', 'phone', 'recovery_code'],
      oauth_authorization_status: ['pending', 'approved', 'denied', 'expired'],
      oauth_client_type: ['public', 'confidential'],
      oauth_registration_type: ['dynamic', 'manual'],
      oauth_response_type: ['code'],
      one_time_token_type: [
        'confirmation_token',
        'reauthentication_token',
        'recovery_token',
        'email_change_token_new',
        'email_change_token_current',
        'phone_change_token',
      ],
    },
  },
  public: {
    Enums: {},
  },
} as const;
