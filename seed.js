'use strict';
/* Default catalogue. ALL PRICES ARE SAMPLE VALUES (INR) – not market rates.
   The business owner edits everything from /admin.html. Seeding only runs on an empty database. */

const PLY = 'Greenply, Century, Kitply, Archidply, Merino, Local / Other';
const LAM = 'Merino, Greenlam, Century, Royale Touche, Virgo, Local / Other';
const HW = 'Hettich, Hafele, Ebco, Godrej, Other / Custom Brand';
const TILE = 'Kajaria, Somany, Nitco, Johnson, Orientbell, Other / Custom Brand';
const COLORS = 'White, Off-white, Light Grey, Charcoal, Black, Walnut, Natural Oak, Teak, Navy Blue, Sage Green, Beige';

function seed(db) {
  if (db.prepare('SELECT COUNT(*) c FROM categories').get().c > 0) return;
  const insCat = db.prepare('INSERT INTO categories(grp,name,sort) VALUES(?,?,?)');
  const insMat = db.prepare(`INSERT INTO materials(category_id,name,description,recommend,brands,colors,sizes,finishes,price,unit,basis,def_qty,head,has_apply,sort)
    VALUES(@category_id,@name,@description,@recommend,@brands,@colors,@sizes,@finishes,@price,@unit,@basis,@def_qty,@head,@has_apply,@sort)`);
  let sort = 0;

  // rows: [name, price, unit, basis, def_qty, description, recommend, extras]
  function cat(grp, name, head, base, rows) {
    const id = insCat.run(grp, name, ++sort).lastInsertRowid;
    rows.forEach((r, i) => {
      const [nm, price, unit, basis, dq, description, recommend, x] = r;
      insMat.run(Object.assign({ category_id: id, name: nm, description: description || '', recommend: recommend || '', brands: '', colors: '',
        sizes: '', finishes: '', price, unit, basis, def_qty: dq || 1, head, has_apply: 0, sort: i }, base, x || {}));
    });
  }

  // A. Woodwork & structure
  cat('A', 'Woodwork & Structure', 'plywood', { brands: PLY, sizes: '12mm, 18mm, 19mm', has_apply: 1 }, [
    ['BWP Marine Plywood', 115, 'sq.ft', 'carcass', 1, 'Boiling-waterproof marine grade ply. Best moisture and termite resistance.', 'Sink unit, base cabinets, wet zones'],
    ['BWR Plywood', 92, 'sq.ft', 'carcass', 1, 'Boiling-water-resistant ply. Good balance of price and durability.', 'Base cabinets, wall cabinets'],
    ['Commercial Plywood', 68, 'sq.ft', 'carcass', 1, 'Economical ply for dry areas.', 'Wall cabinets, internal partitions (dry areas only)'],
    ['Teak Wood', 520, 'sq.ft', 'carcass', 1, 'Solid teak. Premium, long-lasting, high cost.', 'Shutters, frames, premium accents'],
    ['Pine Wood', 280, 'sq.ft', 'carcass', 1, 'Light solid wood with a rustic look.', 'Open shelves, shutters in traditional kitchens']
  ]);
  cat('A', 'Boards (HDHMR / MDF)', 'board', { brands: PLY, sizes: '16mm, 18mm', has_apply: 1 }, [
    ['HDHMR Board', 78, 'sq.ft', 'carcass', 1, 'High-density high-moisture-resistant board. Smooth, stable, good screw hold.', 'Base & wall cabinets, shutters (not for direct water exposure)'],
    ['MDF Board', 52, 'sq.ft', 'carcass', 1, 'Smooth board ideal for paint/PU and membrane finishes.', 'Shutters with PU / membrane finish in dry areas']
  ]);

  // B. Finishing
  const fin = { brands: LAM, colors: COLORS, sizes: '0.8mm, 1mm, 1.25mm', finishes: 'Glossy, Matte, Super Matte, Textured' };
  cat('B', 'External & Internal Finishing', 'laminate', fin, [
    ['Outer Laminates / Sunmica', 58, 'sq.ft', 'shutter', 1, 'Wide range of colours, woodgrains and textures. Durable and easy to clean.', 'All shutters, budget to mid-range'],
    ['Acrylic Sheets', 165, 'sq.ft', 'shutter', 1, 'High-gloss mirror-like finish with deep colours.', 'Modern and luxury kitchens'],
    ['PU Paint Finish', 260, 'sq.ft', 'shutter', 1, 'Smooth sprayed finish, any colour, premium look.', 'Luxury and classic kitchens'],
    ['Membrane Finish', 130, 'sq.ft', 'shutter', 1, 'Vacuum-pressed PVC on MDF/HDHMR. Seamless profiled shutters.', 'Classic and traditional shutters'],
    ['Veneer Finish', 150, 'sq.ft', 'shutter', 1, 'Real wood veneer with natural grain.', 'Warm wooden look, tall units'],
    ['Inner Laminate (0.8mm White / Off-white)', 22, 'sq.ft', 'carcass', 1, 'Easy-clean laminate for the inside of cabinets.', 'All cabinet interiors', { sizes: '0.8mm', colors: 'White, Off-white', finishes: 'Matte' }],
    ['PVC Edge Banding', 12, 'r.ft', 'edge', 1, 'Seals cabinet edges against moisture.', 'All exposed edges', { sizes: '1mm, 2mm' }],
    ['Adhesive – Fevicol Marine / Hi-Per', 780, 'tin', 'fixed', 2, 'Waterproof wood adhesive for panel assembly.', 'Carcass & joinery', { brands: 'Fevicol, Other / Custom Brand', colors: '', sizes: '', finishes: '' }],
    ['Laminate Adhesive (Heatx)', 420, 'tin', 'fixed', 3, 'Contact adhesive for laminate pressing.', 'Laminate application', { brands: 'Heatx, Other / Custom Brand', colors: '', sizes: '', finishes: '' }]
  ]);

  // C. Hardware & accessories
  const hw = { brands: HW };
  cat('C', 'Hardware', 'hardware', hw, [
    ['Soft-Close Hinges', 140, 'piece', 'piece', 24, 'Hydraulic soft-closing hinges, quiet closing.', 'All hinged shutters'],
    ['Tandem Boxes (Soft-close)', 2800, 'piece', 'piece', 4, 'Full-extension soft-close drawer systems.', 'Deep base drawers'],
    ['Telescopic Channels', 380, 'pair', 'piece', 4, 'Ball-bearing drawer channels.', 'Budget drawers'],
    ['Handles', 220, 'piece', 'piece', 16, 'Cabinet handles in steel / zinc / brass finishes.', 'Shutters & drawers'],
    ['G-Profile Handles', 380, 'r.ft', 'run', 1, 'Aluminium G-profile for a handleless look.', 'Handleless & modern kitchens'],
    ['J-Profile Handles', 360, 'r.ft', 'run', 1, 'Aluminium J-profile channel handle.', 'Modern & minimalist kitchens'],
    ['PVC Skirting', 55, 'r.ft', 'run', 1, 'Moisture-proof plinth skirting.', 'Base cabinets'],
    ['Aluminium Skirting', 150, 'r.ft', 'run', 1, 'Premium aluminium plinth skirting.', 'Premium base cabinets'],
    ['Hydraulic Lift-Up Systems', 1800, 'piece', 'piece', 2, 'Lift-up mechanism for wall units.', 'Wall units above hob / counter']
  ]);
  cat('C', 'Kitchen Accessories', 'accessories', hw, [
    ['Stainless Steel 304 Baskets', 3200, 'piece', 'piece', 2, 'SS 304 pull-out baskets.', 'Base units'],
    ['Cutlery Organizers', 1800, 'piece', 'piece', 1, 'Drawer inserts for cutlery.', 'Top drawer'],
    ['Plate Organizers', 2600, 'piece', 'piece', 1, 'Pull-out plate and bowl holder.', 'Deep drawer'],
    ['Cup and Saucer Holders', 1500, 'piece', 'piece', 1, 'Hanging cup and saucer racks.', 'Wall unit / drawer'],
    ['Magic Corner Units', 9500, 'piece', 'piece', 1, 'Swing-out corner pull-out.', 'Blind corners in L / U / G kitchens'],
    ['Carousel Units', 7500, 'piece', 'piece', 1, 'Rotating corner shelves.', 'Corner base units'],
    ['Tall Unit / Pantry Pull-Out', 14500, 'piece', 'piece', 1, 'Full-height pull-out pantry.', 'Tall storage units'],
    ['Bottle Pull-Out', 3200, 'piece', 'piece', 1, 'Narrow pull-out for bottles and oils.', 'Narrow base unit next to hob'],
    ['Thali Basket', 2800, 'piece', 'piece', 1, 'Thali / plate basket with dividers.', 'Base unit'],
    ['Grain Storage Pull-Out', 6500, 'piece', 'piece', 1, 'Pull-out with grain / dal containers.', 'Tall or base unit'],
    ['Under-Sink Organizer', 3200, 'piece', 'piece', 1, 'Organiser built around the plumbing.', 'Sink unit'],
    ['Waste Bin Pull-Out', 3800, 'piece', 'piece', 1, 'Dry/wet waste bin pull-out.', 'Base unit near sink']
  ]);

  // D. Countertop & tiles
  cat('D', 'Countertop', 'countertop', { brands: 'Local / Other, Other / Custom Brand', colors: 'Black, White, Grey, Beige, Brown, Green', sizes: '18mm, 20mm, 30mm', finishes: 'Polished, Leather, Honed' }, [
    ['Granite', 180, 'sq.ft', 'counter', 1, 'Hard-wearing natural stone, heat resistant.', 'Most Indian kitchens'],
    ['Quartz', 380, 'sq.ft', 'counter', 1, 'Engineered stone. Non-porous, stain resistant.', 'Modern & luxury kitchens'],
    ['Nano White', 320, 'sq.ft', 'counter', 1, 'Seamless crystallised glass surface, bright white.', 'White / light kitchens'],
    ['Marble', 260, 'sq.ft', 'counter', 1, 'Natural marble, elegant veining. Needs care.', 'Low-use / premium areas'],
    ['Other Custom Stone', 300, 'sq.ft', 'counter', 1, 'Any other stone – describe it in the model field.', 'Custom requirement']
  ]);
  const wt = { brands: TILE, colors: 'White, Beige, Grey, Black, Blue, Green, Multicolour', sizes: '300x450mm, 300x600mm, 600x600mm' };
  cat('D', 'Wall Tiles', 'tiles', wt, [
    ['Glossy Tiles', 55, 'sq.ft', 'backsplash', 1, 'Reflective, easy-to-wipe wall tiles.', 'Backsplash', { finishes: 'Glossy' }],
    ['Matte Tiles', 55, 'sq.ft', 'backsplash', 1, 'Soft low-reflection finish.', 'Backsplash', { finishes: 'Matte' }],
    ['Ceramic Tiles', 45, 'sq.ft', 'backsplash', 1, 'Economical ceramic wall tiles.', 'Backsplash', { finishes: 'Glossy, Matte' }],
    ['Porcelain Tiles', 85, 'sq.ft', 'backsplash', 1, 'Dense, stain-resistant tiles.', 'Backsplash behind hob', { finishes: 'Glossy, Matte' }],
    ['Designer Backsplash', 140, 'sq.ft', 'backsplash', 1, 'Decorative / mosaic / patterned tiles.', 'Feature wall', { finishes: 'Glossy, Matte, Textured' }]
  ]);
  const ft = { brands: TILE, colors: 'Grey, Beige, White, Black, Wood-look', sizes: '600x600mm, 600x1200mm, 800x800mm' };
  cat('D', 'Floor Tiles', 'tiles', ft, [
    ['Anti-Skid Tiles', 65, 'sq.ft', 'floor', 1, 'Textured surface for wet-area grip.', 'Kitchen floors', { finishes: 'Anti-skid' }],
    ['Matte Finish Tiles', 60, 'sq.ft', 'floor', 1, 'Matte surface hides marks.', 'Kitchen floors', { finishes: 'Matte' }],
    ['Vitrified Tiles', 75, 'sq.ft', 'floor', 1, 'Low-porosity, strong tiles.', 'Kitchen floors', { finishes: 'Glossy, Matte' }]
  ]);
  cat('D', 'Tile & Civil Materials', 'tiles', { brands: 'Other / Custom Brand' }, [
    ['Cement', 400, 'bag', 'fixed', 4, 'Cement for civil work and levelling.', ''],
    ['Sand', 60, 'cft', 'fixed', 30, 'Fine sand for plaster / bedding.', ''],
    ['Tile Adhesive', 650, 'bag (20kg)', 'fixed', 4, 'Polymer tile adhesive.', '', { brands: 'Pidilite, Myk Laticrete, Other / Custom Brand' }],
    ['Grout', 180, 'kg', 'fixed', 3, 'Epoxy / cementitious grout.', '', { colors: 'White, Grey, Beige, Black' }]
  ]);

  // E. Sink & plumbing
  const pl = { brands: 'Nirali, Franke, Carysil, Jaquar, Hindware, Cera, Other / Custom Brand' };
  cat('E', 'Sink & Plumbing', 'plumbing', pl, [
    ['SS 304 Kitchen Sink', 6500, 'piece', 'piece', 1, 'Stainless steel 304 sink.', 'Most kitchens', { sizes: '24x18, 30x18, 37x18 in' }],
    ['Quartz Sink', 14500, 'piece', 'piece', 1, 'Granite-composite sink, scratch resistant.', 'Premium kitchens', { sizes: '24x18, 32x18 in', colors: 'Black, Grey, White' }],
    ['Single Bowl Sink', 5500, 'piece', 'piece', 1, 'Compact single bowl.', 'Small kitchens', { sizes: '24x18, 30x18 in' }],
    ['Double Bowl Sink', 9500, 'piece', 'piece', 1, 'Two bowls, optionally with drainboard.', 'Large families', { sizes: '37x18, 45x20 in' }],
    ['Pull-Out Spray Faucet', 4800, 'piece', 'piece', 1, 'Faucet with flexible pull-out spray.', 'Daily cleaning'],
    ['Swan Neck Faucet', 3800, 'piece', 'piece', 1, 'High-arc swivel faucet.', 'Deep sinks'],
    ['Sink Mixer Tap', 3200, 'piece', 'piece', 1, 'Hot / cold mixer tap.', 'Geyser / hot water'],
    ['Coupling', 250, 'piece', 'piece', 2, 'Connection couplings.', ''],
    ['Waste Pipe', 350, 'piece', 'piece', 1, 'Flexible waste pipe.', ''],
    ['Angle Valves', 380, 'piece', 'piece', 2, 'Isolation valves for taps.', ''],
    ['Drainage Accessories', 900, 'set', 'piece', 1, 'Waste coupling, trap and fittings.', ''],
    ['Water Connection Accessories', 700, 'set', 'piece', 1, 'Connection pipes and fittings.', '']
  ]);

  // F. Appliances & electrical
  const ap = { brands: 'Faber, Elica, Hindware, Glen, Bosch, IFB, Samsung, LG, Kent, Aquaguard, Prestige, Other / Custom Brand' };
  cat('F', 'Kitchen Appliances', 'appliances', ap, [
    ['Kitchen Chimney', 18000, 'piece', 'piece', 1, 'Auto-clean / filterless chimney.', 'Match to hob size', { sizes: '60cm, 75cm, 90cm' }],
    ['Gas Hob', 12000, 'piece', 'piece', 1, 'Built-in glass-top gas hob.', 'Built-in counters', { sizes: '3 burner, 4 burner' }],
    ['Gas Stove', 4500, 'piece', 'piece', 1, 'Free-standing gas stove.', 'Budget kitchens', { sizes: '2 burner, 3 burner, 4 burner' }],
    ['Microwave', 9000, 'piece', 'piece', 1, 'Solo / grill / convection.', '', { sizes: '20L, 25L, 30L' }],
    ['Built-in Oven', 28000, 'piece', 'piece', 1, 'Oven for appliance housing unit.', 'Tall unit with housing', { sizes: '60cm' }],
    ['Refrigerator', 35000, 'piece', 'piece', 1, 'Single / double door or side-by-side.', 'Plan space in layout', { sizes: '250L, 350L, 500L+' }],
    ['RO Water Purifier', 14000, 'piece', 'piece', 1, 'RO + UV purifier.', '', { sizes: '7L, 10L' }],
    ['Mixer Grinder', 4500, 'piece', 'piece', 1, 'Mixer grinder.', '']
  ]);
  const el = { brands: 'Havells, Anchor, Legrand, Schneider, Polycab, Philips, Wipro, Other / Custom Brand' };
  cat('F', 'Electrical & Lighting', 'electrical', el, [
    ['Under-Cabinet LED Lights', 450, 'r.ft', 'run', 1, 'Task lighting below wall cabinets.', 'Counter lighting', { colors: 'Warm White, Neutral White, Cool White' }],
    ['Profile Lights', 650, 'r.ft', 'run', 1, 'Aluminium profile LED strip lights.', 'Accent lighting', { colors: 'Warm White, Neutral White, Cool White' }],
    ['Electrical Switches', 120, 'piece', 'piece', 8, 'Modular switches.', ''],
    ['6A Sockets', 150, 'piece', 'piece', 4, '6 amp sockets.', 'Small appliances'],
    ['15A Sockets', 220, 'piece', 'piece', 3, '15 amp sockets.', 'Fridge, microwave, oven'],
    ['Exhaust Pipe', 600, 'piece', 'piece', 1, 'Exhaust / duct pipe.', ''],
    ['Electrical Wiring', 90, 'point', 'piece', 15, 'Concealed wiring per point.', 'New construction / renovation']
  ]);

  // G. Additional materials
  cat('G', 'Additional Materials', 'additional', { brands: 'Other / Custom Brand' }, [
    ['Aluminium Profile Shutters', 520, 'sq.ft', 'fixed', 15, 'Aluminium frame shutters with glass / panel.', 'Modern, moisture-proof'],
    ['Glass Shutters', 420, 'sq.ft', 'fixed', 10, 'Glass-front cabinet shutters.', 'Display units'],
    ['Toughened Glass', 160, 'sq.ft', 'fixed', 10, 'Toughened glass panels / backsplash.', ''],
    ['Back Panels', 40, 'sq.ft', 'shutter', 1, 'Cabinet back panels.', ''],
    ['Drawer Mats', 180, 'piece', 'piece', 4, 'Anti-slip drawer mats.', ''],
    ['Cabinet Lighting', 600, 'piece', 'piece', 4, 'Inside-cabinet lights.', ''],
    ['Sensor Lights', 900, 'piece', 'piece', 2, 'Motion / door sensor lights.', ''],
    ['Chimney Ducting', 1800, 'lot', 'fixed', 1, 'Duct pipe and fittings.', ''],
    ['Gas Pipeline', 4500, 'lot', 'fixed', 1, 'Gas pipe, regulator, fittings.', ''],
    ['Waterproofing', 28, 'sq.ft', 'floor', 1, 'Floor / wall waterproofing.', 'Wet areas'],
    ['Wall Preparation', 22, 'sq.ft', 'backsplash', 1, 'Plaster, putty, leveling.', ''],
    ['Civil Work', 12000, 'lot', 'fixed', 1, 'Breaking, masonry, platform work.', ''],
    ['Plumbing Modifications', 6000, 'lot', 'fixed', 1, 'Pipe re-routing and point shifts.', ''],
    ['Ceiling Work', 95, 'sq.ft', 'floor', 1, 'False ceiling / ceiling repair.', ''],
    ['Kitchen Waste Management System', 9000, 'piece', 'piece', 1, 'Segregated waste system.', ''],
    ['Cabinet Ventilation Accessories', 350, 'piece', 'piece', 4, 'Ventilation grills / fans.', ''],
    ['Appliance Housing Units', 6500, 'piece', 'piece', 2, 'Tall housing for oven / microwave.', '']
  ]);

  // Labour: name, description, unit, rate, basis, def_qty, kind
  const insL = db.prepare('INSERT INTO labour(name,description,unit,rate,basis,def_qty,kind,sort) VALUES(?,?,?,?,?,?,?,?)');
  [
    ['Kitchen Cabinet Fabrication', 'Workshop fabrication of base, wall and tall cabinets.', 'sq.ft', 160, 'shutter', 1, 'labour'],
    ['Carpenter Labour', 'Skilled carpenter for on-site work.', 'day', 900, 'fixed', 10, 'labour'],
    ['Plywood Cutting & Assembly', 'Panel cutting, edge banding and assembly.', 'sq.ft', 35, 'carcass', 1, 'labour'],
    ['Laminate Installation', 'Laminate pressing on shutters and panels.', 'sq.ft', 28, 'shutter', 1, 'labour'],
    ['Acrylic Installation', 'Acrylic sheet application and finishing.', 'sq.ft', 45, 'shutter', 1, 'labour'],
    ['Hardware Installation', 'Hinges, channels, handles, skirting.', 'piece', 60, 'fixed', 40, 'labour'],
    ['Drawer & Basket Installation', 'Tandem boxes, baskets and organisers.', 'piece', 350, 'fixed', 6, 'labour'],
    ['Granite / Quartz Installation', 'Countertop cutting, polishing, fixing.', 'sq.ft', 45, 'counter', 1, 'labour'],
    ['Tile Installation', 'Wall and floor tile laying.', 'sq.ft', 38, 'tiles', 1, 'labour'],
    ['Plumbing Work', 'Water supply and drainage work.', 'fixed', 3500, 'fixed', 1, 'labour'],
    ['Electrical Work', 'Wiring, switches, lighting.', 'fixed', 4000, 'fixed', 1, 'labour'],
    ['Chimney Installation', 'Chimney mounting and ducting.', 'piece', 1200, 'fixed', 1, 'labour'],
    ['Sink Installation', 'Sink cut-out, fixing and connection.', 'piece', 1500, 'fixed', 1, 'labour'],
    ['Painting & Finishing', 'Wall painting and touch-ups.', 'sq.ft', 18, 'walls', 1, 'labour'],
    ['Civil Modification', 'Masonry modifications.', 'fixed', 8000, 'fixed', 1, 'labour'],
    ['Transportation', 'Material transport to site.', 'fixed', 5000, 'fixed', 1, 'transport'],
    ['Final Cleaning', 'Post-installation deep cleaning.', 'fixed', 2500, 'fixed', 1, 'labour'],
    ['Complete Kitchen Installation', 'End-to-end installation and handover.', 'fixed', 18000, 'fixed', 1, 'installation']
  ].forEach((r, i) => insL.run(...r.slice(0, 7), i));

  const insLay = db.prepare('INSERT INTO layouts(code,name,description,sort) VALUES(?,?,?,?)');
  [
    ['l', 'L-Shaped Kitchen', 'Two adjoining walls. Efficient work triangle and a good fit for most homes.'],
    ['u', 'U-Shaped Kitchen', 'Three walls of storage and counter space. Ideal for medium and large kitchens.'],
    ['straight', 'Straight / One-Wall Kitchen', 'Everything along a single wall. Simple and ideal for compact spaces.'],
    ['island', 'Island Kitchen', 'Adds a freestanding island for prep, dining and storage. Needs open space.'],
    ['galley', 'Parallel / Galley Kitchen', 'Two parallel counters with a walkway between. Very efficient.'],
    ['g', 'G-Shaped Kitchen', 'U-shape with a peninsula return. Maximum storage and counter space.'],
    ['custom', 'Custom Kitchen Design', 'Upload reference images of a design you like and describe your needs.']
  ].forEach((r, i) => insLay.run(...r, i));

  const insSt = db.prepare('INSERT INTO styles(name,description,sort) VALUES(?,?,?)');
  [
    ['Modern Kitchen', 'Clean lines, flat-panel cabinets, neutral palette with one bold accent.'],
    ['Minimalist Kitchen', 'Uncluttered surfaces, concealed storage, muted colours.'],
    ['Luxury Kitchen', 'Premium finishes such as acrylic / PU, marble counters, brass accents, statement lighting.'],
    ['Contemporary Kitchen', 'Current trends: mixed textures, wood and matte tones, integrated lighting.'],
    ['Traditional Indian Kitchen', 'Warm wood tones, framed shutters, brass handles, patterned tiles, ample storage.'],
    ['Scandinavian Kitchen', 'Light woods, white cabinets, soft daylight, functional simplicity.'],
    ['Industrial Kitchen', 'Dark metal and concrete tones, open shelves, matte black fittings.'],
    ['Classic Kitchen', 'Raised-panel shutters, cornice detailing, timeless colours.'],
    ['Handleless Kitchen', 'Profile / push-to-open shutters for a seamless, sleek front.'],
    ['Two-Tone Kitchen', 'Different upper and lower cabinet colours or finishes.']
  ].forEach((r, i) => insSt.run(...r, i));

  const setS = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
  Object.entries({
    business_name: 'Modular Kitchen Studio', phone_display: '+91 70824 65338', phone_tel: '+917082465338', whatsapp_number: '917082465338',
    gst_pct: '18', transport_fixed: '0', other_pct: '3', turnkey_pct: '8',
    disclaimer: 'All prices are indicative estimates based on rates entered by the business. Final measurements, material availability and quotation will be verified before construction.'
  }).forEach(([k, v]) => setS.run(k, v));
}

module.exports = { seed };
