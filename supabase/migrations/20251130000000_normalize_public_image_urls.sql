-- Store unencoded public asset paths in image_url (e.g. /Chicken Sisig.png not /Chicken%20Sisig.png).

UPDATE menu_items
SET image_url = replace(replace(image_url, '%2520', ' '), '%20', ' ')
WHERE image_url LIKE '/%' AND image_url LIKE '%\%%';

UPDATE base_products
SET image_url = replace(replace(image_url, '%2520', ' '), '%20', ' ')
WHERE image_url LIKE '/%' AND image_url LIKE '%\%%';