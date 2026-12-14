-- Fix the broken trigger_welcome_email function
CREATE OR REPLACE FUNCTION public.trigger_welcome_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_email text;
  user_name text;
BEGIN
  -- Get user info from auth.users
  SELECT email, raw_user_meta_data ->> 'full_name'
  INTO user_email, user_name
  FROM auth.users 
  WHERE id = NEW.id;
  
  -- Only send if we have a valid email
  IF user_email IS NOT NULL THEN
    PERFORM
      net.http_post(
        url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/send-welcome-email',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_role_key', true), '')
        ),
        body := jsonb_build_object(
          'userId', NEW.id::text,
          'email', user_email,
          'fullName', COALESCE(user_name, '')
        )
      );
  END IF;
  
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Don't block profile creation if email sending fails
  RETURN NEW;
END;
$$;