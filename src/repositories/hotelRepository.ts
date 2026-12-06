import pool from '../db.code/db';

/*
For getHotels:
    Default: return all hotels.
    Invalid search value (in case of id): return 400 Bad Request.
    Valid search with no matches: return an empty array.
*/

export async function getAllCities() {
  const cityList = await pool.query('SELECT DISTINCT city FROM hotels ORDER BY city ASC');
  return cityList.rows.map(row => row.city);
}

export async function findHotels(filters: { hotelId?: number; name?: string; city?: string }) {
  const values: Array<string | number> = []; // Stores query parameter values in order for $1, $2, etc.
  const conditions: string[] = []; // Stores SQL condition strings that will later form the WHERE clause.

  if (filters.hotelId !== undefined) {
    values.push(filters.hotelId);
    conditions.push(`id = $${values.length}`);
  }

  if (filters.name !== undefined) {
    values.push(filters.name);
    conditions.push(`LOWER(name) = LOWER($${values.length})`);
  }

  if (filters.city !== undefined) {
    values.push(filters.city);
    conditions.push(`LOWER(city) = LOWER($${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''; // Rule 1: when no filters are provided, WHERE is empty so query returns all hotels.

  const result = await pool.query(
    `
    SELECT *
    FROM hotels
    ${whereClause}
    ORDER BY id ASC
    `,
    values
  );

  return result.rows; // Rule 3: if filters are valid but no rows match, PostgreSQL returns an empty array.
}

/*
For createHotel:
    - name required
    - city required
    - both must be non-empty strings after trim

For updateHotel:
    - id must be valid number
    - at least one of name/city required
    - provided fields must be non-empty strings after trim
    - if update returns null → 404
*/

export async function createHotel(name: string, city: string) {
  const result = await pool.query(
    `
        INSERT INTO hotels (name, city)
        VALUES ($1, $2)
        RETURNING *
        `,
    [name, city]
  );
  return result.rows[0];
}

export async function updateHotel(hotelId: number, name?: string, city?: string) {
  const result = await pool.query(
    `
        UPDATE hotels
        SET name = COALESCE($2, name), city = COALESCE($3, city)
        WHERE id = $1
        RETURNING *
        `,
    [hotelId, name, city]
  );
  return result.rows[0];
}
