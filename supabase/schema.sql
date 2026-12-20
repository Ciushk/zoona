-- Zoona.ro — Schema PostgreSQL / Supabase
-- Publicarea anunțurilor este 100% GRATUITĂ. Monetizare exclusiv prin promotion_orders.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- Normalizare text fără diacritice pentru căutare românească
CREATE OR REPLACE FUNCTION public.zoona_normalize_ro(input text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(unaccent(coalesce(input, '')));
$$;

-- 1. Utilizatori (extinde auth.users din Supabase)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  avatar_url text,
  phone text,
  phone_verified boolean NOT NULL DEFAULT false,
  id_verified boolean NOT NULL DEFAULT false,
  avg_response_minutes integer NOT NULL DEFAULT 30,
  rating_avg numeric(3,1) NOT NULL DEFAULT 10.0,
  rating_count integer NOT NULL DEFAULT 0,
  city text NOT NULL DEFAULT 'București',
  county text NOT NULL DEFAULT 'București',
  bio text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Categorii (cu schema JSONB pentru atribute dinamice)
CREATE TABLE IF NOT EXISTS public.categories (
  id text PRIMARY KEY,
  parent_id text REFERENCES public.categories(id) ON DELETE SET NULL,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  icon text NOT NULL DEFAULT 'Tag',
  attributes_schema jsonb NOT NULL DEFAULT '[]'::jsonb
);

-- 3. Anunțuri
CREATE TABLE IF NOT EXISTS public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category_id text NOT NULL REFERENCES public.categories(id),
  subcategory text,
  title text NOT NULL,
  slug text NOT NULL,
  description text NOT NULL,
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  currency text NOT NULL DEFAULT 'RON' CHECK (currency IN ('RON', 'EUR')),
  negotiable boolean NOT NULL DEFAULT false,
  condition text NOT NULL CHECK (condition IN ('nou', 'ca_nou', 'folosit', 'defect')),
  seller_type text NOT NULL DEFAULT 'persoana_fizica' CHECK (seller_type IN ('persoana_fizica', 'firma')),
  is_accessory boolean NOT NULL DEFAULT false,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  county text NOT NULL,
  city text NOT NULL,
  neighborhood text,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  local_pickup_only boolean NOT NULL DEFAULT true,
  ships_by_courier boolean NOT NULL DEFAULT false,
  contact_phone text,
  whatsapp_phone text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'sold', 'paused', 'draft')),
  promoted_until timestamptz,
  promotion_tier text NOT NULL DEFAULT 'none' CHECK (promotion_tier IN ('none', 'bump', 'promoted_7d', 'boost_14d')),
  bumped_at timestamptz NOT NULL DEFAULT now(),
  views_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', public.zoona_normalize_ro(title || ' ' || description || ' ' || city || ' ' || county))
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_listings_search ON public.listings USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_listings_category_status ON public.listings (category_id, status, is_accessory);
CREATE INDEX IF NOT EXISTS idx_listings_city_county ON public.listings (county, city);
CREATE INDEX IF NOT EXISTS idx_listings_promotion ON public.listings (promotion_tier, promoted_until DESC, bumped_at DESC);

-- 4. Imagini anunțuri
CREATE TABLE IF NOT EXISTS public.listing_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt text,
  position integer NOT NULL DEFAULT 0
);

-- 5. Comenzi promovări (Stripe Checkout)
CREATE TABLE IF NOT EXISTS public.promotion_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('bump', 'promoted_7d', 'boost_14d')),
  amount_ron numeric(10,2) NOT NULL,
  stripe_session_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'demo_paid')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Favorite
CREATE TABLE IF NOT EXISTS public.favorites (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

-- 7. Căutări salvate
CREATE TABLE IF NOT EXISTS public.saved_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  label text NOT NULL,
  query text NOT NULL DEFAULT '',
  category_slug text,
  city text,
  radius_km integer,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Conversații & Mesaje (Supabase Realtime)
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id, seller_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  text text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Tranzacții (deblochează evaluarea reciprocă timp de 21 de zile)
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  buyer_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  marked_sold_at timestamptz NOT NULL DEFAULT now(),
  review_window_ends_at timestamptz NOT NULL DEFAULT (now() + interval '21 days'),
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_participants ON public.transactions (seller_id, buyer_id, listing_id);

-- 10. Evaluări reciproce (scară 10 puncte: 2.5 / 5.0 / 7.5 / 10.0, publicare oarbă)
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reviewee_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reviewer_role text NOT NULL CHECK (reviewer_role IN ('buyer', 'seller')),
  scores jsonb NOT NULL,
  overall_score numeric(3,1) NOT NULL CHECK (overall_score >= 2.5 AND overall_score <= 10.0),
  comment text NOT NULL DEFAULT '' CHECK (char_length(comment) <= 400),
  reply_text text,
  reply_at timestamptz,
  is_published boolean NOT NULL DEFAULT false,
  deleted_by_author_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (transaction_id, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_reviewee_published ON public.reviews (reviewee_id, is_published, deleted_by_author_at);

-- Funcție recalculare scor mediu (scară 10) pe public.users
CREATE OR REPLACE FUNCTION public.recalculate_user_rating(target_user_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_avg numeric(3,1);
  v_cnt integer;
BEGIN
  SELECT
    coalesce(round(avg(overall_score), 1), 10.0),
    count(*)::integer
  INTO v_avg, v_cnt
  FROM public.reviews
  WHERE reviewee_id = target_user_id
    AND is_published = true
    AND deleted_by_author_at IS NULL;

  UPDATE public.users
  SET rating_avg = v_avg,
      rating_count = v_cnt
  WHERE id = target_user_id;
END;
$$;

-- Trigger publicare simultană „oarbă” (Double-Blind) + recalculare scor
CREATE OR REPLACE FUNCTION public.handle_review_double_blind()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_window_end timestamptz;
  v_other_exists boolean;
BEGIN
  SELECT review_window_ends_at INTO v_window_end
  FROM public.transactions
  WHERE id = NEW.transaction_id;

  SELECT exists(
    SELECT 1 FROM public.reviews
    WHERE transaction_id = NEW.transaction_id
      AND reviewer_id <> NEW.reviewer_id
      AND deleted_by_author_at IS NULL
  ) INTO v_other_exists;

  IF (v_other_exists OR (v_window_end IS NOT NULL AND now() > v_window_end))
     AND NEW.deleted_by_author_at IS NULL THEN
    NEW.is_published := true;
    UPDATE public.reviews
    SET is_published = true
    WHERE transaction_id = NEW.transaction_id
      AND id <> NEW.id
      AND deleted_by_author_at IS NULL
      AND is_published = false;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_review_double_blind
  BEFORE INSERT ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_review_double_blind();

CREATE OR REPLACE FUNCTION public.trg_after_review_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.recalculate_user_rating(NEW.reviewee_id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_review_recalc_rating
  AFTER INSERT OR UPDATE OF is_published, deleted_by_author_at ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_after_review_change();

-- Publică automat evaluările ale căror ferestre de 21 de zile au expirat (rulabil prin pg_cron)
CREATE OR REPLACE FUNCTION public.publish_expired_reviews()
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  r record;
BEGIN
  FOR r IN
    UPDATE public.reviews rv
    SET is_published = true
    FROM public.transactions tx
    WHERE rv.transaction_id = tx.id
      AND rv.is_published = false
      AND rv.deleted_by_author_at IS NULL
      AND now() > tx.review_window_ends_at
    RETURNING rv.reviewee_id
  LOOP
    PERFORM public.recalculate_user_rating(r.reviewee_id);
  END LOOP;
END;
$$;

-- 11. Raportări abuz / anunțuri / recenzii suspecte
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  reporter_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Row Level Security (RLS)
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Politici de bază
CREATE POLICY "Anunțurile active sunt publice" ON public.listings
  FOR SELECT USING (status = 'active' OR status = 'sold' OR auth.uid() = user_id);
CREATE POLICY "Proprietarul gestionează propriile anunțuri" ON public.listings
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Imaginile sunt publice" ON public.listing_images
  FOR SELECT USING (true);
CREATE POLICY "Utilizatorul își vede propriile favorite" ON public.favorites
  FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Participanții își văd conversațiile" ON public.conversations
  FOR SELECT USING (auth.uid() = buyer_id OR auth.uid() = seller_id);
CREATE POLICY "Participanții își văd mesajele" ON public.messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );
CREATE POLICY "Participanții își văd tranzacțiile" ON public.transactions
  FOR SELECT USING (auth.uid() = seller_id OR auth.uid() = buyer_id);
CREATE POLICY "Vânzătorul creează și actualizează tranzacția" ON public.transactions
  FOR ALL USING (auth.uid() = seller_id);
CREATE POLICY "Recenziile publicate sunt vizibile, autorul își vede propriile recenzii" ON public.reviews
  FOR SELECT USING ((is_published = true AND deleted_by_author_at IS NULL) OR auth.uid() = reviewer_id);
CREATE POLICY "Participanții pot trimite o singură evaluare în fereastra de 21 de zile" ON public.reviews
  FOR INSERT WITH CHECK (auth.uid() = reviewer_id);
CREATE POLICY "Persoana evaluată poate răspunde sau autorul poate șterge definitiv" ON public.reviews
  FOR UPDATE USING (auth.uid() = reviewee_id OR auth.uid() = reviewer_id);
CREATE POLICY "Oricine poate raporta un anunț sau o recenzie" ON public.reports
  FOR INSERT WITH CHECK (true);
