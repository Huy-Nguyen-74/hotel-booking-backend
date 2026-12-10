import {
  findAvailableRooms,
  findRooms,
  createRoom as repositoryCreateRoom,
  updateRoom as repositoryUpdateRoom,
} from '../repositories/roomRepository'; // Repository module path.
import { findHotels } from '../repositories/hotelRepository';
import { AppError } from '../errors/AppError';

// Get rooms is restricted to admin and staff, while search available rooms is open to guests and public users.
export async function getRooms(filters: {
  hotelId?: number;
  roomId?: number;
  type?: string;
  price?: number;
  capacity?: number;
}) {
  return await findRooms(filters);
}

export async function searchAvailableRooms(filters: {
  hotelId?: number;
  city?: string;
  type?: string;
  guestCount?: number;
  minPrice?: number;
  maxPrice?: number;
  checkInDate?: string;
  checkOutDate?: string;
}) {
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Tokyo'}).format(new Date());

  if (filters.checkInDate && new Date(filters.checkInDate) < new Date(today)) {
    throw new AppError('checkInDate cannot be in the past', 400);
  }
  
  if (
    filters.checkInDate &&
    filters.checkOutDate &&
    new Date(filters.checkInDate) >= new Date(filters.checkOutDate)
  ) {
    throw new AppError('checkInDate must be before checkOutDate', 400);
  }

  if (
    filters.minPrice !== undefined &&
    filters.maxPrice !== undefined &&
    filters.minPrice > filters.maxPrice
  ) {
    throw new AppError('minPrice cannot be greater than maxPrice', 400);
  }

  const availableRooms = await findAvailableRooms(filters);
  return availableRooms;
}

export async function createRoom(hotelId: number, type: string, price: number, capacity: number) {
  const hotel = await findHotels({ hotelId });
  if (!hotel || hotel.length === 0) {
    throw new AppError('Hotel not found', 404);
  }

  return await repositoryCreateRoom(hotelId, type, price, capacity);
}

export async function updateRoom(roomId: number, type?: string, price?: number, capacity?: number) {
  const room = await findRooms({ roomId });
  if (!room || room.length === 0) {
    throw new AppError('Room not found', 404);
  }

  return await repositoryUpdateRoom(roomId, type, price, capacity);
}
