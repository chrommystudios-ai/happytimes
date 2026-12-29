-- Populate official business contact details on public.settings
alter table public.settings
  alter column business_name set default 'Happy Times Bakes';

update public.settings
   set business_name = 'Happy Times Bakes',
       business_address = '21, RAJARAJESHWARI LAYOUT, SRINIVASA NAGAR, Coimbatore South, Podanur, Coimbatore, Tamil Nadu - 641023',
       contact_phone = '+91 8072482840',
       whatsapp = '+91 8072482840'
 where id = 1;
