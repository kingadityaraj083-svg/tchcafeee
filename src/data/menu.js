export const EXTRA_CHEESE_PRICE = 10;
export const PARCEL_FEE = 10;

export const EXTRA_CHEESE_CATEGORIES = new Set([
  'Sandwich (5 Inch)',
  'Grilled Sandwich (5 Inch)',
  'Pizza (7 Inch)',
]);

export const ORDER_STATUSES = [
  'Order Placed',
  'Preparing',
  'Ready for Pickup / Out',
  'Completed',
];

export const CAFE_TABLES = [
  { id: 'T-01', label: 'Table 1' },
  { id: 'T-02', label: 'Table 2' },
  { id: 'T-03', label: 'Table 3' },
  { id: 'T-04', label: 'Table 4' },
  { id: 'T-05', label: 'Table 5' },
  { id: 'T-06', label: 'Table 6' },
  { id: 'T-07', label: 'Table 7' },
  { id: 'T-08', label: 'Table 8' },
];

export const CATEGORIES = [
  'All',
  'Seasonal Special',
  'Cold Coffee',
  'Hot Offerings',
  'Cream Shakes',
  'Chocolate Shakes',
  'Garlic Bread',
  'Fries',
  'Burger',
  'Maggi',
  'Pasta',
  'Toast',
  'Sandwich (5 Inch)',
  'Grilled Sandwich (5 Inch)',
  'Pizza (7 Inch)',
  'TCH Special & Bakery',
];

export const MENU_ITEMS = [
  // Seasonal Special
  {
    id: 'khari-patice',
    name: 'Delicious Khari Patice',
    category: 'Seasonal Special',
    price: 35,
    description: 'Flaky, golden-baked bakery patice with spiced Pune-style filling.',
    tag: 'Thu & Sun Special',
    isSeasonalKhari: true,
    veg: true,
  },

  // Cold Coffee
  {
    id: 'thick-cold-coffee',
    name: 'Thick Cold Coffee',
    category: 'Cold Coffee',
    price: 40,
    description: 'Classic creamy Pune-style blended cold coffee.',
    veg: true,
  },
  {
    id: 'tch-sp-cold-coffee',
    name: 'TCH Sp. Cold Coffee',
    category: 'Cold Coffee',
    price: 50,
    description: 'Our signature house-roasted rich cold coffee.',
    tag: 'Bestseller',
    veg: true,
  },
  {
    id: 'thick-cold-coffee-crush',
    name: 'Thick Cold Coffee with Crush',
    category: 'Cold Coffee',
    price: 55,
    description: 'Velvety thick cold coffee swirled with chocolate crush.',
    veg: true,
  },
  {
    id: 'thick-cold-coffee-ice-cream',
    name: 'Thick Cold Coffee with Ice-Cream',
    category: 'Cold Coffee',
    price: 60,
    description: 'Topped with a generous scoop of vanilla ice cream.',
    veg: true,
  },

  // Hot Offerings
  {
    id: 'hot-coffee',
    name: 'Hot Coffee',
    category: 'Hot Offerings',
    price: 40,
    description: 'Freshly brewed aromatic espresso milk coffee.',
    veg: true,
  },
  {
    id: 'hot-coffee-1-by-2',
    name: 'Hot Coffee 1 By 2',
    category: 'Hot Offerings',
    price: 50,
    description: 'Two warm cups shared — classic café style.',
    veg: true,
  },
  {
    id: 'hot-chocolate',
    name: 'Hot Chocolate',
    category: 'Hot Offerings',
    price: 50,
    description: 'Rich melted cocoa blended into steamed milk.',
    tag: 'Cozy Pick',
    veg: true,
  },
  {
    id: 'hot-chocolate-1-by-2',
    name: 'Hot Chocolate 1 By 2',
    category: 'Hot Offerings',
    price: 60,
    description: 'Shareable twin serving of thick hot chocolate.',
    veg: true,
  },

  // Cream Shakes
  {
    id: 'strawberry-shake',
    name: 'Strawberry',
    category: 'Cream Shakes',
    price: 40,
    description: 'Chilled creamy strawberry milkshake.',
    veg: true,
  },
  {
    id: 'mango-shake',
    name: 'Mango',
    category: 'Cream Shakes',
    price: 50,
    description: 'Smooth, thick Alphonso-style mango cream shake.',
    veg: true,
  },
  {
    id: 'pista-shake',
    name: 'Pista',
    category: 'Cream Shakes',
    price: 50,
    description: 'Nutty pistachio cream shake.',
    veg: true,
  },
  {
    id: 'chocolate-cream-shake',
    name: 'Chocolate',
    category: 'Cream Shakes',
    price: 60,
    description: 'Silky classic chocolate cream shake.',
    veg: true,
  },

  // Chocolate Shakes
  {
    id: 'cold-chocolate',
    name: 'Cold Chocolate',
    category: 'Chocolate Shakes',
    price: 70,
    description: 'Intense chilled dark & milk cocoa blend.',
    veg: true,
  },
  {
    id: 'kit-kat-shake',
    name: 'Kit Kat Shake',
    category: 'Chocolate Shakes',
    price: 80,
    description: 'Crunchy wafer chocolate blended into thick shake.',
    veg: true,
  },
  {
    id: 'oreo-shake',
    name: 'Oreo Shake',
    category: 'Chocolate Shakes',
    price: 80,
    description: 'Cookies & cream indulgence with crushed Oreo.',
    tag: 'Popular',
    veg: true,
  },
  {
    id: 'cad-m',
    name: 'CAD M',
    category: 'Chocolate Shakes',
    price: 100,
    description: 'Pune’s iconic thick chocolate Cad-M shake.',
    tag: 'Pune Classic',
    veg: true,
  },
  {
    id: 'cad-b',
    name: 'CAD B',
    category: 'Chocolate Shakes',
    price: 100,
    description: 'Rich molten-chocolate style Cad-B dessert shake.',
    tag: 'Pune Classic',
    veg: true,
  },
  {
    id: 'tch-special-shake',
    name: 'TCH Special',
    category: 'Chocolate Shakes',
    price: 110,
    description: 'The Cake House’s loaded signature chocolate shake.',
    tag: 'Chef Special',
    veg: true,
  },

  // Garlic Bread
  {
    id: 'garlic-bread',
    name: 'Garlic Bread',
    category: 'Garlic Bread',
    price: 60,
    description: 'Toasted herb-butter garlic bread slices.',
    veg: true,
  },
  {
    id: 'cheese-garlic-bread',
    name: 'Cheese Garlic Bread',
    category: 'Garlic Bread',
    price: 70,
    description: 'Loaded with bubbling mozzarella & herbs.',
    veg: true,
  },
  {
    id: 'peri-peri-garlic-bread',
    name: 'Peri Peri Spicy-Cheese Garlic Bread',
    category: 'Garlic Bread',
    price: 80,
    description: 'Fiery peri-peri seasoning over melted cheese garlic bread.',
    veg: true,
  },

  // Fries
  {
    id: 'regular-fries',
    name: 'Regular Fries',
    category: 'Fries',
    price: 80,
    description: 'Crisp golden salted potato fries.',
    veg: true,
  },
  {
    id: 'peri-peri-fries',
    name: 'Peri Peri Fries',
    category: 'Fries',
    price: 90,
    description: 'Tossed in house peri-peri spice dust.',
    veg: true,
  },
  {
    id: 'cheese-fries',
    name: 'Cheese Fries',
    category: 'Fries',
    price: 100,
    description: 'Crispy fries drizzled with warm liquid cheese.',
    veg: true,
  },

  // Burger
  {
    id: 'veg-burger',
    name: 'Veg Burger',
    category: 'Burger',
    price: 70,
    description: 'Crispy herb-veggie patty, lettuce & house mayo.',
    veg: true,
  },
  {
    id: 'veg-cheese-burger',
    name: 'Veg Cheese Burger',
    category: 'Burger',
    price: 80,
    description: 'Classic veg burger layered with a melted cheese slice.',
    veg: true,
  },
  {
    id: 'tandoori-cheese-burger',
    name: 'Tandoori Cheese Burger',
    category: 'Burger',
    price: 90,
    description: 'Smoky tandoori mayo, crunchy patty & cheese.',
    veg: true,
  },

  // Maggi
  {
    id: 'plain-maggi',
    name: 'Plain Maggi',
    category: 'Maggi',
    price: 60,
    description: 'Comforting hot masala noodles cooked to perfection.',
    veg: true,
  },
  {
    id: 'masala-maggi',
    name: 'Masala Maggi',
    category: 'Maggi',
    price: 70,
    description: 'Sautéed veggies & extra café-style tadka masala.',
    veg: true,
  },
  {
    id: 'cheese-maggi',
    name: 'Cheese Maggi',
    category: 'Maggi',
    price: 80,
    description: 'Creamy, cheesy masala Maggi topped with grated cheese.',
    tag: 'Bestseller',
    veg: true,
  },

  // Pasta
  {
    id: 'white-sauce-pasta',
    name: 'White Sauce Pasta',
    category: 'Pasta',
    price: 100,
    description: 'Creamy garlic-alfredo penne with sweet corn & olives.',
    veg: true,
  },
  {
    id: 'red-sauce-pasta',
    name: 'Red Sauce Pasta',
    category: 'Pasta',
    price: 110,
    description: 'Tangy spiced arrabbiata penne with herbs & veggies.',
    veg: true,
  },

  // Toast
  {
    id: 'corn-chilli-toast',
    name: 'Corn Chilli Toast',
    category: 'Toast',
    price: 70,
    description: 'Crisp toast topped with sweet corn, green chillies & cheese.',
    veg: true,
  },
  {
    id: 'spicy-cheesy-toast',
    name: 'Spicy Cheesy Toast',
    category: 'Toast',
    price: 80,
    description: 'Golden toasted bread smothered in spiced molten cheese.',
    veg: true,
  },

  // Sandwich (5 Inch)
  {
    id: 'butter-sandwich',
    name: 'Butter Sandwich',
    category: 'Sandwich (5 Inch)',
    price: 50,
    description: 'Soft 5-inch bread layered with fresh salted butter.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'chutney-sandwich',
    name: 'Chutney Sandwich',
    category: 'Sandwich (5 Inch)',
    price: 50,
    description: 'Zesty house mint-coriander chutney & butter sandwich.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'veg-sandwich',
    name: 'Veg Sandwich',
    category: 'Sandwich (5 Inch)',
    price: 70,
    description: 'Fresh cucumber, tomato, capsicum, onion & green chutney.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'club-sandwich-3-layer',
    name: 'Club Sandwich 3 Layer',
    category: 'Sandwich (5 Inch)',
    price: 100,
    description: 'Hearty triple-decker café club sandwich.',
    tag: 'Filling',
    supportsExtraCheese: true,
    veg: true,
  },

  // Grilled Sandwich (5 Inch)
  {
    id: 'veg-cheese-grilled',
    name: 'Veg Cheese Grilled',
    category: 'Grilled Sandwich (5 Inch)',
    price: 90,
    description: 'Crisp grilled 5-inch sandwich stuffed with veggies & cheese.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'corn-cheese-grilled',
    name: 'Corn Cheese Grilled',
    category: 'Grilled Sandwich (5 Inch)',
    price: 90,
    description: 'Sweet corn kernels & gooey melted cheese grilled golden.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'tandoori-paneer-grilled',
    name: 'Tandoori Paneer Grilled',
    category: 'Grilled Sandwich (5 Inch)',
    price: 100,
    description: 'Char-spiced tandoori paneer cubes & melted cheese.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'paneer-peri-peri-grilled',
    name: 'Paneer Peri Peri Grilled Sandwich',
    category: 'Grilled Sandwich (5 Inch)',
    price: 100,
    description: 'Spicy peri-peri paneer with crunchy veggies & cheese.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'cheesy-tch-special-grilled',
    name: 'Cheesy TCH Special',
    category: 'Grilled Sandwich (5 Inch)',
    price: 110,
    description: 'Triple-cheese house special grilled sandwich.',
    tag: 'House Favourite',
    supportsExtraCheese: true,
    veg: true,
  },

  // Pizza (7 Inch)
  {
    id: 'margherita-pizza',
    name: 'Margherita',
    category: 'Pizza (7 Inch)',
    price: 110,
    description: '7-inch crust, rich tomato basil sauce & mozzarella.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'veg-celebration-pizza',
    name: 'Veg Celebration',
    category: 'Pizza (7 Inch)',
    price: 120,
    description: 'Onion, capsicum, sweet corn, tomato & mozzarella.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'cheese-chilli-corn-pizza',
    name: 'Cheese Chilli Corn',
    category: 'Pizza (7 Inch)',
    price: 130,
    description: 'Fiery green chilli, golden corn & extra stretchy cheese.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'tandoori-paneer-pizza',
    name: 'Tandoori Paneer Pizza',
    category: 'Pizza (7 Inch)',
    price: 140,
    description: 'Smoky tandoori paneer, red paprika & mozzarella.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'peri-peri-paneer-pizza',
    name: 'Peri Peri Paneer Pizza',
    category: 'Pizza (7 Inch)',
    price: 140,
    description: 'Spiced peri-peri paneer, bell peppers & cheese.',
    supportsExtraCheese: true,
    veg: true,
  },
  {
    id: 'tch-bonanza-pizza',
    name: 'TCH Bonanza Pizza',
    category: 'Pizza (7 Inch)',
    price: 170,
    description: 'Fully loaded house bonanza with paneer, corn, olives & herbs.',
    tag: 'Signature',
    supportsExtraCheese: true,
    veg: true,
  },

  // TCH Special & Bakery
  {
    id: 'veg-puff',
    name: 'Veg Puff',
    category: 'TCH Special & Bakery',
    price: 20,
    description: 'Crisp layered pastry stuffed with spiced veg masala.',
    veg: true,
  },
  {
    id: 'khobra-cake',
    name: 'Khobra Cake',
    category: 'TCH Special & Bakery',
    price: 25,
    description: 'Traditional soft coconut tea-time bakery slice.',
    veg: true,
  },
  {
    id: 'chocolate-balls',
    name: 'Chocolate Balls',
    category: 'TCH Special & Bakery',
    price: 25,
    description: 'Fudgy chocolate truffle balls rolled in cocoa sprinkles.',
    veg: true,
  },
  {
    id: 'chocolate-muffin',
    name: 'Chocolate Muffin',
    category: 'TCH Special & Bakery',
    price: 35,
    description: 'Warm, fluffy double-choco chip muffin.',
    veg: true,
  },
  {
    id: 'bun-maska',
    name: 'Bun Maska',
    category: 'TCH Special & Bakery',
    price: 45,
    description: 'Soft sweetened bakery bun slathered with creamy butter.',
    tag: 'Chai Time',
    veg: true,
  },
  {
    id: 'choco-lava',
    name: 'Choco Lava',
    category: 'TCH Special & Bakery',
    price: 50,
    description: 'Warm cake with a gooey molten chocolate centre.',
    veg: true,
  },
  {
    id: 'donut',
    name: 'Donut',
    category: 'TCH Special & Bakery',
    price: 50,
    description: 'Soft glazed classic ring donut.',
    veg: true,
  },
  {
    id: 'flavour-donut',
    name: 'Flavour Donut',
    category: 'TCH Special & Bakery',
    price: 60,
    description: 'Chocolate, strawberry or caramel-glazed specialty donut.',
    veg: true,
  },
  {
    id: 'walnut-brownie',
    name: 'Walnut Brownie',
    category: 'TCH Special & Bakery',
    price: 80,
    description: 'Dense dark-chocolate brownie studded with toasted walnuts.',
    veg: true,
  },
  {
    id: 'truffle-pastry-ice-cream',
    name: 'Truffle Pastry with Ice Cream',
    category: 'TCH Special & Bakery',
    price: 100,
    description: 'Decadent Dutch truffle pastry paired with vanilla ice cream.',
    veg: true,
  },
  {
    id: 'walnut-brownie-ice-cream',
    name: 'Walnut Brownie with Ice-Cream',
    category: 'TCH Special & Bakery',
    price: 100,
    description: 'Warm walnut brownie topped with chilled vanilla scoop.',
    veg: true,
  },
  {
    id: 'sizzling-brownie',
    name: 'Sizzling Brownie',
    category: 'TCH Special & Bakery',
    price: 150,
    description: 'Hot skillet brownie with ice cream & pouring chocolate fudge.',
    tag: 'Must Try',
    veg: true,
  },
];

export function supportsExtraCheese(item) {
  return Boolean(item?.supportsExtraCheese || EXTRA_CHEESE_CATEGORIES.has(item?.category));
}

export function isThursdayOrSunday(date = new Date()) {
  const day = date.getDay(); // 0 = Sunday, 4 = Thursday
  return day === 0 || day === 4;
}

export function getKhariAvailability(overrideMode = 'auto', date = new Date()) {
  const scheduledToday = isThursdayOrSunday(date);
  const weekdayName = date.toLocaleDateString('en-IN', { weekday: 'long' });

  if (overrideMode === 'force_on') {
    return {
      available: true,
      scheduledToday,
      overridden: true,
      overrideMode,
      weekdayName,
      badgeText: 'Available Today (Owner Override)',
      reason: `Today is ${weekdayName}. Normally Thursday & Sunday only, enabled today by owner.`,
    };
  }

  if (overrideMode === 'force_off') {
    return {
      available: false,
      scheduledToday,
      overridden: true,
      overrideMode,
      weekdayName,
      badgeText: 'Unavailable Today (Paused by Owner)',
      reason: `Today is ${weekdayName}. Temporarily paused by the café owner.`,
    };
  }

  return {
    available: scheduledToday,
    scheduledToday,
    overridden: false,
    overrideMode: 'auto',
    weekdayName,
    badgeText: scheduledToday
      ? `Available Today (${weekdayName})`
      : `Available Thu & Sun Only (Today: ${weekdayName})`,
    reason: scheduledToday
      ? `It's ${weekdayName}! Fresh Delicious Khari Patice is baking today.`
      : `Today is ${weekdayName}. Delicious Khari Patice is freshly baked on Thursday & Sunday only.`,
  };
}
