-- TCH & CAFÉ — Production Supabase PostgreSQL Schema & Menu Seed
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard/project/wpejnhmcfpolgcocffdt/sql/new)
-- Create the owner user (thecakehouse1213@gmail.com) in Supabase Authentication -> Users.

CREATE SEQUENCE IF NOT EXISTS public.tch_order_seq START 101;
GRANT USAGE, SELECT ON SEQUENCE public.tch_order_seq TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.menu_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  description TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT '',
  supports_extra_cheese BOOLEAN NOT NULL DEFAULT FALSE,
  is_seasonal_khari BOOLEAN NOT NULL DEFAULT FALSE,
  veg BOOLEAN NOT NULL DEFAULT TRUE,
  sold_out BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY DEFAULT ('TCH-' || nextval('public.tch_order_seq')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  order_mode TEXT NOT NULL,
  table_number TEXT NOT NULL DEFAULT '',
  parcel_fee INTEGER NOT NULL DEFAULT 0,
  parcel_count INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'Pending',
  razorpay_order_id TEXT NOT NULL DEFAULT '',
  razorpay_payment_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Order Placed',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cafe_settings (
  id TEXT PRIMARY KEY,
  khari_override TEXT NOT NULL DEFAULT 'auto',
  instagram_url TEXT NOT NULL,
  google_review_url TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);
CREATE INDEX IF NOT EXISTS idx_menu_items_sort ON public.menu_items (sort_order);

-- Row Level Security
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafe_settings ENABLE ROW LEVEL SECURITY;

-- Menu: public read, owner-only write
DROP POLICY IF EXISTS "Public read menu" ON public.menu_items;
CREATE POLICY "Public read menu" ON public.menu_items
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Owner manage menu" ON public.menu_items;
CREATE POLICY "Owner manage menu" ON public.menu_items
  FOR ALL TO authenticated
  USING ((select auth.jwt() ->> 'email') = 'thecakehouse1213@gmail.com')
  WITH CHECK ((select auth.jwt() ->> 'email') = 'thecakehouse1213@gmail.com');

-- Café settings: public read, owner-only write
DROP POLICY IF EXISTS "Public read cafe settings" ON public.cafe_settings;
CREATE POLICY "Public read cafe settings" ON public.cafe_settings
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Owner manage cafe settings" ON public.cafe_settings;
CREATE POLICY "Owner manage cafe settings" ON public.cafe_settings
  FOR ALL TO authenticated
  USING ((select auth.jwt() ->> 'email') = 'thecakehouse1213@gmail.com')
  WITH CHECK ((select auth.jwt() ->> 'email') = 'thecakehouse1213@gmail.com');

-- Orders: public read & create, owner-only update
DROP POLICY IF EXISTS "Public read orders" ON public.orders;
CREATE POLICY "Public read orders" ON public.orders
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public create orders" ON public.orders;
CREATE POLICY "Public create orders" ON public.orders
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Owner update orders" ON public.orders;
CREATE POLICY "Owner update orders" ON public.orders
  FOR UPDATE TO authenticated
  USING ((select auth.jwt() ->> 'email') = 'thecakehouse1213@gmail.com')
  WITH CHECK ((select auth.jwt() ->> 'email') = 'thecakehouse1213@gmail.com');

-- Enable Realtime on orders, menu_items, cafe_settings
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders, public.menu_items, public.cafe_settings;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- Seed default café settings (no demo orders seeded)
INSERT INTO public.cafe_settings (id, khari_override, instagram_url, google_review_url)
VALUES (
  'default',
  'auto',
  'https://www.instagram.com/tch_pune?evlk=anJ4NXphOGpua2sx',
  'https://www.google.com/maps/place/TCH+BAKERY+%26+CAFETERIA/@18.4579299,73.8799075,17z/data=!4m18!1m9!3m8!1s0x3bc2eb001f4d561d:0x99195d87fbb40df6!2sTCH+BAKERY+%26+CAFETERIA!8m2!3d18.4579248!4d73.8824824!9m1!1b1!16s%2Fg%2F11yxfzfrf9!3m7!1s0x3bc2eb001f4d561d:0x99195d87fbb40df6!8m2!3d18.4579248!4d73.8824824!9m1!1b1!16s%2Fg%2F11yxfzfrf9?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D'
)
ON CONFLICT (id) DO NOTHING;

-- Seed all 62 TCH & CAFÉ menu items
INSERT INTO public.menu_items (
  id, name, category, price, description, tag,
  supports_extra_cheese, is_seasonal_khari, veg, sold_out, sort_order
) VALUES
  ('khari-patice', 'Delicious Khari Patice', 'Seasonal Special', 35, 'Flaky, golden-baked bakery patice with spiced Pune-style filling.', 'Thu & Sun Special', false, true, true, false, 1),
  ('thick-cold-coffee', 'Thick Cold Coffee', 'Cold Coffee', 40, 'Classic creamy Pune-style blended cold coffee.', '', false, false, true, false, 2),
  ('tch-sp-cold-coffee', 'TCH Sp. Cold Coffee', 'Cold Coffee', 50, 'Our signature house-roasted rich cold coffee.', 'Bestseller', false, false, true, false, 3),
  ('thick-cold-coffee-crush', 'Thick Cold Coffee with Crush', 'Cold Coffee', 55, 'Velvety thick cold coffee swirled with chocolate crush.', '', false, false, true, false, 4),
  ('thick-cold-coffee-ice-cream', 'Thick Cold Coffee with Ice-Cream', 'Cold Coffee', 60, 'Topped with a generous scoop of vanilla ice cream.', '', false, false, true, false, 5),
  ('hot-coffee', 'Hot Coffee', 'Hot Offerings', 40, 'Freshly brewed aromatic espresso milk coffee.', '', false, false, true, false, 6),
  ('hot-coffee-1-by-2', 'Hot Coffee 1 By 2', 'Hot Offerings', 50, 'Two warm cups shared — classic café style.', '', false, false, true, false, 7),
  ('hot-chocolate', 'Hot Chocolate', 'Hot Offerings', 50, 'Rich melted cocoa blended into steamed milk.', 'Cozy Pick', false, false, true, false, 8),
  ('hot-chocolate-1-by-2', 'Hot Chocolate 1 By 2', 'Hot Offerings', 60, 'Shareable twin serving of thick hot chocolate.', '', false, false, true, false, 9),
  ('strawberry-shake', 'Strawberry', 'Cream Shakes', 40, 'Chilled creamy strawberry milkshake.', '', false, false, true, false, 10),
  ('mango-shake', 'Mango', 'Cream Shakes', 50, 'Smooth, thick Alphonso-style mango cream shake.', '', false, false, true, false, 11),
  ('pista-shake', 'Pista', 'Cream Shakes', 50, 'Nutty pistachio cream shake.', '', false, false, true, false, 12),
  ('chocolate-cream-shake', 'Chocolate', 'Cream Shakes', 60, 'Silky classic chocolate cream shake.', '', false, false, true, false, 13),
  ('cold-chocolate', 'Cold Chocolate', 'Chocolate Shakes', 70, 'Intense chilled dark & milk cocoa blend.', '', false, false, true, false, 14),
  ('kit-kat-shake', 'Kit Kat Shake', 'Chocolate Shakes', 80, 'Crunchy wafer chocolate blended into thick shake.', '', false, false, true, false, 15),
  ('oreo-shake', 'Oreo Shake', 'Chocolate Shakes', 80, 'Cookies & cream indulgence with crushed Oreo.', 'Popular', false, false, true, false, 16),
  ('cad-m', 'CAD M', 'Chocolate Shakes', 100, 'Pune’s iconic thick chocolate Cad-M shake.', 'Pune Classic', false, false, true, false, 17),
  ('cad-b', 'CAD B', 'Chocolate Shakes', 100, 'Rich molten-chocolate style Cad-B dessert shake.', 'Pune Classic', false, false, true, false, 18),
  ('tch-special-shake', 'TCH Special', 'Chocolate Shakes', 110, 'The Cake House’s loaded signature chocolate shake.', 'Chef Special', false, false, true, false, 19),
  ('garlic-bread', 'Garlic Bread', 'Garlic Bread', 60, 'Toasted herb-butter garlic bread slices.', '', false, false, true, false, 20),
  ('cheese-garlic-bread', 'Cheese Garlic Bread', 'Garlic Bread', 70, 'Loaded with bubbling mozzarella & herbs.', '', false, false, true, false, 21),
  ('peri-peri-garlic-bread', 'Peri Peri Spicy-Cheese Garlic Bread', 'Garlic Bread', 80, 'Fiery peri-peri seasoning over melted cheese garlic bread.', '', false, false, true, false, 22),
  ('regular-fries', 'Regular Fries', 'Fries', 80, 'Crisp golden salted potato fries.', '', false, false, true, false, 23),
  ('peri-peri-fries', 'Peri Peri Fries', 'Fries', 90, 'Tossed in house peri-peri spice dust.', '', false, false, true, false, 24),
  ('cheese-fries', 'Cheese Fries', 'Fries', 100, 'Crispy fries drizzled with warm liquid cheese.', '', false, false, true, false, 25),
  ('veg-burger', 'Veg Burger', 'Burger', 70, 'Crispy herb-veggie patty, lettuce & house mayo.', '', false, false, true, false, 26),
  ('veg-cheese-burger', 'Veg Cheese Burger', 'Burger', 80, 'Classic veg burger layered with a melted cheese slice.', '', false, false, true, false, 27),
  ('tandoori-cheese-burger', 'Tandoori Cheese Burger', 'Burger', 90, 'Smoky tandoori mayo, crunchy patty & cheese.', '', false, false, true, false, 28),
  ('plain-maggi', 'Plain Maggi', 'Maggi', 60, 'Comforting hot masala noodles cooked to perfection.', '', false, false, true, false, 29),
  ('masala-maggi', 'Masala Maggi', 'Maggi', 70, 'Sautéed veggies & extra café-style tadka masala.', '', false, false, true, false, 30),
  ('cheese-maggi', 'Cheese Maggi', 'Maggi', 80, 'Creamy, cheesy masala Maggi topped with grated cheese.', 'Bestseller', false, false, true, false, 31),
  ('white-sauce-pasta', 'White Sauce Pasta', 'Pasta', 100, 'Creamy garlic-alfredo penne with sweet corn & olives.', '', false, false, true, false, 32),
  ('red-sauce-pasta', 'Red Sauce Pasta', 'Pasta', 110, 'Tangy spiced arrabbiata penne with herbs & veggies.', '', false, false, true, false, 33),
  ('corn-chilli-toast', 'Corn Chilli Toast', 'Toast', 70, 'Crisp toast topped with sweet corn, green chillies & cheese.', '', false, false, true, false, 34),
  ('spicy-cheesy-toast', 'Spicy Cheesy Toast', 'Toast', 80, 'Golden toasted bread smothered in spiced molten cheese.', '', false, false, true, false, 35),
  ('butter-sandwich', 'Butter Sandwich', 'Sandwich (5 Inch)', 50, 'Soft 5-inch bread layered with fresh salted butter.', '', true, false, true, false, 36),
  ('chutney-sandwich', 'Chutney Sandwich', 'Sandwich (5 Inch)', 50, 'Zesty house mint-coriander chutney & butter sandwich.', '', true, false, true, false, 37),
  ('veg-sandwich', 'Veg Sandwich', 'Sandwich (5 Inch)', 70, 'Fresh cucumber, tomato, capsicum, onion & green chutney.', '', true, false, true, false, 38),
  ('club-sandwich-3-layer', 'Club Sandwich 3 Layer', 'Sandwich (5 Inch)', 100, 'Hearty triple-decker café club sandwich.', 'Filling', true, false, true, false, 39),
  ('veg-cheese-grilled', 'Veg Cheese Grilled', 'Grilled Sandwich (5 Inch)', 90, 'Crisp grilled 5-inch sandwich stuffed with veggies & cheese.', '', true, false, true, false, 40),
  ('corn-cheese-grilled', 'Corn Cheese Grilled', 'Grilled Sandwich (5 Inch)', 90, 'Sweet corn kernels & gooey melted cheese grilled golden.', '', true, false, true, false, 41),
  ('tandoori-paneer-grilled', 'Tandoori Paneer Grilled', 'Grilled Sandwich (5 Inch)', 100, 'Char-spiced tandoori paneer cubes & melted cheese.', '', true, false, true, false, 42),
  ('paneer-peri-peri-grilled', 'Paneer Peri Peri Grilled Sandwich', 'Grilled Sandwich (5 Inch)', 100, 'Spicy peri-peri paneer with crunchy veggies & cheese.', '', true, false, true, false, 43),
  ('cheesy-tch-special-grilled', 'Cheesy TCH Special', 'Grilled Sandwich (5 Inch)', 110, 'Triple-cheese house special grilled sandwich.', 'House Favourite', true, false, true, false, 44),
  ('margherita-pizza', 'Margherita', 'Pizza (7 Inch)', 110, '7-inch crust, rich tomato basil sauce & mozzarella.', '', true, false, true, false, 45),
  ('veg-celebration-pizza', 'Veg Celebration', 'Pizza (7 Inch)', 120, 'Onion, capsicum, sweet corn, tomato & mozzarella.', '', true, false, true, false, 46),
  ('cheese-chilli-corn-pizza', 'Cheese Chilli Corn', 'Pizza (7 Inch)', 130, 'Fiery green chilli, golden corn & extra stretchy cheese.', '', true, false, true, false, 47),
  ('tandoori-paneer-pizza', 'Tandoori Paneer Pizza', 'Pizza (7 Inch)', 140, 'Smoky tandoori paneer, red paprika & mozzarella.', '', true, false, true, false, 48),
  ('peri-peri-paneer-pizza', 'Peri Peri Paneer Pizza', 'Pizza (7 Inch)', 140, 'Spiced peri-peri paneer, bell peppers & cheese.', '', true, false, true, false, 49),
  ('tch-bonanza-pizza', 'TCH Bonanza Pizza', 'Pizza (7 Inch)', 170, 'Fully loaded house bonanza with paneer, corn, olives & herbs.', 'Signature', true, false, true, false, 50),
  ('veg-puff', 'Veg Puff', 'TCH Special & Bakery', 20, 'Crisp layered pastry stuffed with spiced veg masala.', '', false, false, true, false, 51),
  ('khobra-cake', 'Khobra Cake', 'TCH Special & Bakery', 25, 'Traditional soft coconut tea-time bakery slice.', '', false, false, true, false, 52),
  ('chocolate-balls', 'Chocolate Balls', 'TCH Special & Bakery', 25, 'Fudgy chocolate truffle balls rolled in cocoa sprinkles.', '', false, false, true, false, 53),
  ('chocolate-muffin', 'Chocolate Muffin', 'TCH Special & Bakery', 35, 'Warm, fluffy double-choco chip muffin.', '', false, false, true, false, 54),
  ('bun-maska', 'Bun Maska', 'TCH Special & Bakery', 45, 'Soft sweetened bakery bun slathered with creamy butter.', 'Chai Time', false, false, true, false, 55),
  ('choco-lava', 'Choco Lava', 'TCH Special & Bakery', 50, 'Warm cake with a gooey molten chocolate centre.', '', false, false, true, false, 56),
  ('donut', 'Donut', 'TCH Special & Bakery', 50, 'Soft glazed classic ring donut.', '', false, false, true, false, 57),
  ('flavour-donut', 'Flavour Donut', 'TCH Special & Bakery', 60, 'Chocolate, strawberry or caramel-glazed specialty donut.', '', false, false, true, false, 58),
  ('walnut-brownie', 'Walnut Brownie', 'TCH Special & Bakery', 80, 'Dense dark-chocolate brownie studded with toasted walnuts.', '', false, false, true, false, 59),
  ('truffle-pastry-ice-cream', 'Truffle Pastry with Ice Cream', 'TCH Special & Bakery', 100, 'Decadent Dutch truffle pastry paired with vanilla ice cream.', '', false, false, true, false, 60),
  ('walnut-brownie-ice-cream', 'Walnut Brownie with Ice-Cream', 'TCH Special & Bakery', 100, 'Warm walnut brownie topped with chilled vanilla scoop.', '', false, false, true, false, 61),
  ('sizzling-brownie', 'Sizzling Brownie', 'TCH Special & Bakery', 150, 'Hot skillet brownie with ice cream & pouring chocolate fudge.', 'Must Try', false, false, true, false, 62)
ON CONFLICT (id) DO NOTHING;
