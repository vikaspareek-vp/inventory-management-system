// Illustrative INR prices and fictional suppliers for the shared demo.
export const categories = {
  LAP: ['Laptops', 'Notebooks for work, study and travel'],
  MOB: ['Smartphones', 'Unlocked smartphones and mobile handsets'],
  MON: ['Monitors', 'Desktop displays for design, office work and gaming'],
  KEY: ['Keyboards', 'Mechanical and low-profile keyboards'],
  MOU: ['Mice', 'Wireless, ergonomic and gaming mice'],
  AUD: ['Audio Devices', 'Headsets, earphones and portable speakers'],
  SSD: ['Storage Devices', 'Internal drives, memory cards and portable storage'],
  NET: ['Networking', 'Routers, switches and wireless adapters'],
  OPT: ['Optical Drives', 'Discontinued CD and DVD hardware'],
  VID: ['Video Adapters', 'Legacy display connectors'],
};

export const suppliers = {
  apex: ['Apex Electronics', 'Rahul Sharma', 'Delhi'],
  nova: ['TechNova Distribution', 'Amit Verma', 'Mumbai'],
  prime: ['Prime IT Solutions', 'Neha Gupta', 'Bengaluru'],
  hub: ['Digital Hub', 'Rohit Singh', 'Jaipur'],
  next: ['NextGen Computers', 'Priya Mehta', 'Pune'],
  wave: ['Wavefront Audio', 'Anika Rao', 'Chennai'],
  byte: ['Byte Valley Systems', 'Kabir Jain', 'Indore'],
  link: ['Linkfield Networks', 'Vivek Das', 'Kolkata'],
  orbit: ['Orbit Mobile Supply', 'Isha Shah', 'Ahmedabad'],
  pixel: ['Pixel Grove Displays', 'Arjun Nair', 'Kochi'],
  disc: ['Discway Imports', 'Tara Lal', 'Noida'],
  cable: ['Old Port Cables', 'Sana Roy', 'Surat'],
};

function item(sku, name, description, supplier, price, quantity, lowStockThreshold) {
  return { sku, name, description, supplier, price, quantity, lowStockThreshold, unit: 'pcs' };
}

export const products = [
  item('LAP-DELL-001', 'Dell Inspiron 15', 'Core i5, 16 GB RAM, 512 GB SSD', 'apex', 52999, 25, 5),
  item('LAP-HP-002', 'HP Pavilion 14', '14-inch FHD, Ryzen 5, 512 GB SSD', 'prime', 47990, 3, 4),
  item('LAP-LEN-003', 'Lenovo IdeaPad Slim 3', '15.6-inch FHD, Core i3, 8 GB RAM', 'next', 34999, 7, 3),
  item('LAP-ACR-004', 'Acer Aspire 5', '15.6-inch IPS, Core i5, 512 GB SSD', 'nova', 45990, 0, 5),
  item('LAP-ASU-005', 'ASUS Vivobook 16', '16-inch WUXGA, Ryzen 7, 16 GB RAM', 'prime', 56990, 8, 3),

  item('MOB-SAM-001', 'Samsung Galaxy A35', '5G, 128 GB, Awesome Navy', 'orbit', 25999, 10, 4),
  item('MOB-APL-002', 'Apple iPhone 15', '128 GB, black, USB-C', 'nova', 59900, 8, 3),
  item('MOB-ONE-003', 'OnePlus Nord CE4', '8 GB RAM, 256 GB, Celadon Marble', 'orbit', 26999, 4, 4),
  item('MOB-MOT-004', 'Motorola Edge 50 Fusion', '5G, 128 GB, Forest Blue', 'hub', 22999, 12, 5),
  item('MOB-RED-005', 'Redmi Note 13', '5G, 128 GB, AMOLED display', 'apex', 15999, 17, 5),

  item('MON-LG-001', 'LG UltraGear 24GN65R', '24-inch FHD IPS, 144 Hz', 'pixel', 12990, 13, 4),
  item('MON-DEL-002', 'Dell P2422H', '24-inch IPS, adjustable stand', 'apex', 15499, 9, 3),
  item('MON-BEN-003', 'BenQ GW2780', '27-inch FHD, built-in speakers', 'pixel', 11990, 12, 5),
  item('MON-SAM-004', 'Samsung Odyssey G5', '27-inch curved QHD display', 'nova', 23990, 2, 4),
  item('MON-ACR-005', 'Acer Nitro VG240Y', '23.8-inch FHD, HDMI and DisplayPort', 'pixel', 9999, 0, 5),

  item('KEY-LOG-001', 'Logitech K380', 'Compact Bluetooth keyboard, graphite', 'hub', 2599, 32, 8),
  item('KEY-RED-002', 'Redragon K552', 'Tenkeyless mechanical keyboard, red backlight', 'next', 2999, 24, 6),
  item('KEY-DEL-003', 'Dell KB216', 'Full-size USB keyboard with number pad', 'apex', 549, 7, 10),
  item('KEY-HP-004', 'HP 150 Wired', 'USB membrane keyboard, black', 'prime', 699, 48, 12),
  item('KEY-KEY-005', 'Keychron K2', 'Wireless mechanical keyboard, brown switches', 'byte', 7499, 9, 3),

  item('MOU-LOG-001', 'Logitech M185', '2.4 GHz wireless mouse with USB receiver', 'hub', 799, 53, 12),
  item('MOU-HP-002', 'HP X1000', 'Wired optical mouse, 1000 DPI', 'prime', 399, 4, 10),
  item('MOU-RAZ-003', 'Razer DeathAdder Essential', 'Ergonomic gaming mouse, 6400 DPI', 'next', 1499, 19, 6),
  item('MOU-DEL-004', 'Dell MS116', 'USB optical mouse with scroll wheel', 'apex', 369, 64, 15),
  item('MOU-LOG-005', 'Logitech MX Master 3S', 'Quiet clicks, USB-C charging, graphite', 'byte', 8995, 11, 3),

  item('AUD-JBL-001', 'JBL Flip 6', 'Portable Bluetooth speaker, waterproof', 'wave', 9999, 16, 5),
  item('AUD-SON-002', 'Sony WH-CH520', 'Wireless on-ear headphones, blue', 'wave', 4490, 0, 6),
  item('AUD-BOA-003', 'boAt Airdopes 141', 'True wireless earbuds with charging case', 'hub', 1299, 37, 10),
  item('AUD-LOG-004', 'Logitech H390', 'USB headset with noise-cancelling microphone', 'prime', 2995, 18, 5),
  item('AUD-SEN-005', 'Sennheiser HD 206', 'Closed-back wired stereo headphones', 'wave', 1799, 3, 5),

  item('SSD-SAM-001', 'Samsung 980', '1 TB NVMe M.2 internal SSD', 'byte', 6999, 15, 6),
  item('SSD-SAN-002', 'SanDisk Ultra Flair', '64 GB USB 3.0 flash drive', 'hub', 549, 72, 20),
  item('SSD-KIN-003', 'Kingston A400', '480 GB SATA SSD, 2.5-inch', 'byte', 2599, 26, 8),
  item('SSD-WD-004', 'WD My Passport', '2 TB USB portable hard drive', 'next', 6499, 13, 4),
  item('SSD-SAN-005', 'SanDisk Extreme microSD', '128 GB, U3, V30 memory card', 'nova', 1299, 8, 12),

  item('NET-TPL-001', 'TP-Link Archer C6', 'AC1200 dual-band gigabit router', 'link', 2299, 21, 6),
  item('NET-DLK-002', 'D-Link DGS-1008A', '8-port unmanaged gigabit switch', 'link', 1599, 15, 4),
  item('NET-TPL-003', 'TP-Link RE305', 'Dual-band Wi-Fi range extender', 'link', 1999, 0, 5),
  item('NET-ASU-004', 'ASUS RT-AX53U', 'AX1800 dual-band Wi-Fi 6 router', 'next', 4999, 3, 4),
  item('NET-TPL-005', 'TP-Link Archer T2U Nano', 'AC600 USB Wi-Fi adapter', 'link', 849, 34, 9),
];

export const archivedProducts = [
  item('OPT-LG-001', 'LG Slim DVD Writer', 'External USB DVD drive', 'disc', 1799, 0, 3),
  item('OPT-ASU-002', 'ASUS DRW-24D5MT', 'Internal SATA DVD writer', 'disc', 1299, 0, 3),
  item('VID-VGA-001', 'VGA to HDMI Converter', 'Legacy adapter with audio input', 'cable', 499, 0, 4),
  item('VID-DVI-002', 'DVI to HDMI Cable', 'Single-link DVI, 1.8 m', 'cable', 399, 0, 4),
  item('NET-DLK-006', 'D-Link DIR-600', 'Wireless N150 router', 'link', 999, 0, 2),
];
