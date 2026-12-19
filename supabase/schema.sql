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
  rating_avg numeric(2,1) NOT NULL DEFAULT 5.0,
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

-- 9. Recenzii vânzători
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Raportări abuz / anunțuri suspecte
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
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Politici de bază
CREATE POLICY "Anunțurile active sunt publice" ON public.listings
  FOR SELECT USING (status = 'active' OR auth.uid() = user_id);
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
CREATE POLICY "Oricine poate raporta un anunț" ON public.reports
  FOR INSERT WITH CHECK (true);
