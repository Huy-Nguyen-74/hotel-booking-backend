/*
This file contains integration tests for the following booking routes:

router.get("/bookings", authenticateToken, authorizeRoles("admin", "staff"), getBookings);
router.get("/bookings/:bookingId", authenticateToken, authorizeRoles("admin", "staff"), getBookingById);
router.post("/bookings", authenticateToken, authorizeRoles("admin", "staff"), createBooking);
router.patch("/bookings/:bookingId", authenticateToken, authorizeRoles("admin", "staff"), updateBooking);
router.delete("/bookings/:bookingId", authenticateToken, authorizeRoles("admin"), deleteBooking);
*/

import { afterAll, afterEach, beforeAll, describe, expect, it } from "@jest/globals";
import jwt from "jsonwebtoken";
import request from "supertest";
import { app } from "../src/app";
import pool from "../src/db.code/db";
import { authHeaders } from "../src/helpers/authHelper";
import { futureDate } from "../src/helpers/dateHelper";
import { adminLoginForTest, staffLoginForTest } from "../src/helpers/loginHelper";

const createdBookingIds: number[] = [];

let adminToken = ""; // Stores the JWT once so every protected request in this file can reuse it.
let staffToken = ""; // Stores the JWT once so every protected request in this file can reuse it.
let guestToken = ""; // Stores the JWT once

beforeAll(async () => {
  // Logs in once before the test suite starts.
  adminToken = await adminLoginForTest();
  staffToken = await staffLoginForTest();
});

describe("GET /bookings/:bookingId", () => {
  it("returns 401 when no auth token is provided", async () => {
    const response = await request(app).get("/bookings/1");
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      message: "Authentication token missing",
    });
  });

  it("returns 403 when a guest tries to access a booking via staff/admin routes", async () => {
    const createGuestResponse = await request(app).post("/guests").send({
      firstName: "Guest Test",
      lastName: "User",
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(createGuestResponse.status).toBe(201);

    // POST /guests doesn't return a token, so log in separately to get one.
    const loginResponse = await request(app).post("/login").send({
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(loginResponse.status).toBe(200);
    guestToken = loginResponse.body.token;

    const response = await request(app).get("/bookings/1").set(authHeaders(guestToken));
    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      message: "Access denied",
    });

    // Clean up: delete the guest user after the test
    const deleteGuestResponse = await pool.query("DELETE FROM users WHERE email = $1", ["guest.test@hotel.local"]);
    expect(deleteGuestResponse.rowCount).toBe(1); // Ensure the guest user was deleted
  });
  
  it("returns 404 when admin requests a booking that does not exist", async () => {
    const response = await request(app).get("/bookings/999").set(authHeaders(adminToken));
    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Booking not found",
    });
  });

  it("returns 404 when staff requests a booking that does not exist", async () => {
    const response = await request(app).get("/bookings/999").set(authHeaders(staffToken));
    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Booking not found",
    });
  });
});

describe("GET /bookings", () => {
  /*
  Here are a list of filters:
    hotelId?: number;
    roomId?: number;
    guestName?: string;
    checkInDate?: string;
    checkOutDate?: string;

  Checklist:
    - It should return 401 Unauthorized when no token is provided.
    - It should return 400 Bad Request if invalid query parameters are provided.

    - It should return 200 OK and all bookings when no filters are provided.
    - It should return an empty array if no bookings match the filters.
    - It should return 200 OK and an array of bookings if valid filters are provided.
  */

  it("returns 401 when no auth token is provided", async () => {
    const response = await request(app).get("/bookings");
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      message: "Authentication token missing",
    });
  });

  it("returns 403 when a guest tries to access bookings via staff/admin routes", async () => {
    const createGuestResponse = await request(app).post("/guests").send({
      firstName: "Guest Test",
      lastName: "User",
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(createGuestResponse.status).toBe(201);

    // POST /guests doesn't return a token, so log in separately to get one.
    const loginResponse = await request(app).post("/login").send({
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(loginResponse.status).toBe(200);
    guestToken = loginResponse.body.token;

    const response = await request(app).get("/bookings").set(authHeaders(guestToken));
    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      message: "Access denied",
    });
    // Clean up: delete the guest user after the test
    const deleteGuestResponse = await pool.query("DELETE FROM users WHERE email = $1", ["guest.test@hotel.local"]);
    expect(deleteGuestResponse.rowCount).toBe(1); // Ensure the guest user was deleted
  });

  it("returns 400 when an admin provides invalid query parameters, such as hotelId", async () => {
    const response = await request(app).get("/bookings?hotelId=invalid").set(authHeaders(adminToken));
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: "hotelId must be an integer greater than 0",
    });
  });

  it("returns 400 when a staff provides invalid query parameters, such as roomId", async () => {
    const response = await request(app).get("/bookings?roomId=invalid").set(authHeaders(staffToken));
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: "roomId must be an integer greater than 0",
    });
  });
  
  // Skip guestName validation for now, since it can be any string, including empty strings.

  // Skip checkInDate and checkOutDate validation for now, since they can be any string, including empty strings.

  it("returns 200 and all bookings when admin provides no filters", async () => {
    const response = await request(app).get("/bookings").set(authHeaders(adminToken));
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it("returns 200 and an empty array when admin provides filters, such as hotelId, that match no bookings", async () => {
    const response = await request(app).get("/bookings?hotelId=999").set(authHeaders(adminToken));
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBe(0);
  });

    it("returns 200 and an array of bookings when admin provides valid filters, such as hotelId", async () => {
      const response = await request(app).get("/bookings?hotelId=10").set(authHeaders(adminToken));
      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
});

describe("POST /bookings", () => {
  it("returns 401 when no auth token is provided", async () => {
    const response = await request(app).post("/bookings").send({
      hotelId: 1,
      roomId: 1,
      guestName: "Test Guest",
      checkInDate: futureDate(10, 1),
      checkOutDate: futureDate(10, 3),
    });
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      message: "Authentication token missing",
    });
  });

  it("returns 403 when a guest tries to create a booking via staff/admin routes", async () => {
    const createGuestResponse = await request(app).post("/guests").send({
      firstName: "Guest Test",
      lastName: "User",
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(createGuestResponse.status).toBe(201);

    // POST /guests doesn't return a token, so log in separately to get one.
    const loginResponse = await request(app).post("/login").send({
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(loginResponse.status).toBe(200);
    guestToken = loginResponse.body.token;

    const response = await request(app).post("/bookings").set(authHeaders(guestToken));
    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      message: "Access denied",
    });
    // Clean up: delete the guest user after the test
    const deleteGuestResponse = await pool.query("DELETE FROM users WHERE email = $1", ["guest.test@hotel.local"]);
    expect(deleteGuestResponse.rowCount).toBe(1); // Ensure the guest user was deleted
  });
  
  it("returns 400 when required fields are missing", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 1,
      roomId: 1,
    });

    expect(response.status).toBe(400);

    expect(response.body).toEqual({
      success: false,
      message: "hotelId, roomId, guestName, guestCount, checkInDate, and checkOutDate fields are required",
    });
  });

  it("returns 404 when hotel does not exist", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 999,
      roomId: 1,
      guestName: "Invalid Hotel Test",
      guestCount: 1,
      checkInDate: futureDate(10, 1),
      checkOutDate: futureDate(10, 3),
    });

    expect(response.status).toBe(404);

    expect(response.body).toEqual({
      success: false,
      message: "Hotel not found",
    });
  });

  it("returns 404 when room does not exist in the specified hotel", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 999,
      guestName: "Invalid Room Test",
      guestCount: 1,
      checkInDate: futureDate(10, 10),
      checkOutDate: futureDate(10, 12),
    });

    expect(response.status).toBe(404);

    expect(response.body).toEqual({
      success: false,
      message: "Room not found in the specified hotel",
    });
  });

  it("returns 400 when guestCount is not a positive integer", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 10,
      roomId: 1,
      guestName: "Invalid Guest Count Test",
      guestCount: -1,
      checkInDate: futureDate(10, 10),
      checkOutDate: futureDate(10, 12),
    });

    expect(response.status).toBe(400);

    expect(response.body).toEqual({
      success: false,
      message: "guestCount must be an integer greater than 0",
    });
  });

  it("returns 400 when guestCount is missing", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 10,
      roomId: 1,
      guestName: "Missing Guest Count Test",
      checkInDate: futureDate(10, 10),
      checkOutDate: futureDate(10, 12),
    });

    expect(response.status).toBe(400);

    expect(response.body).toEqual({
      success: false,
      message: "hotelId, roomId, guestName, guestCount, checkInDate, and checkOutDate fields are required",
    });
  });

  it("returns 400 when guestCount exceeds room capacity", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 10,
      roomId: 1,
      guestName: "Exceed Guest Count Test",
      guestCount: 10, // Assuming the room capacity is less than 10
      checkInDate: futureDate(10, 10),
      checkOutDate: futureDate(10, 12),
    });

    expect(response.status).toBe(400);

    expect(response.body).toEqual({
      success: false,
      message: "Guest count exceeds room capacity",
    });
  });

  it("returns 400 when checkOutDate is before checkInDate", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 10,
      roomId: 1,
      guestName: "Invalid Date Test",
      guestCount: 1,
      checkInDate: futureDate(10, 10),
      checkOutDate: futureDate(10, 5),
    });

    expect(response.status).toBe(400);

    expect(response.body).toEqual({
      success: false,
      message: "checkOutDate must be after checkInDate",
    });
  });

  it("returns 409 when booking dates overlap an existing booking", async () => {
    // First, create a booking to overlap with
    const createResponse = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Overlap Test",
      guestCount: 2,
      checkInDate: futureDate(11, 1),
      checkOutDate: futureDate(11, 5),
    });
    expect(createResponse.status).toBe(201);

    createdBookingIds.push(createResponse.body.booking.bookingId);

    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Overlap Test 2",
      guestCount: 2,
      checkInDate: futureDate(11, 3),
      checkOutDate: futureDate(11, 7),
    });

    expect(response.status).toBe(409);

    expect(response.body).toEqual({
      success: false,
      message: "Room is already booked for the selected dates",
    });
  });

  it("creates a booking when request data is valid (without guestUserId)", async () => {
    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Success Test",
      guestCount: 2,
      checkInDate: futureDate(12, 12),
      checkOutDate: futureDate(12, 15),
    });

    expect(response.status).toBe(201);

    createdBookingIds.push(response.body.booking.bookingId);

    expect(response.body.message).toBe("Booking created successfully");
    expect(response.body.booking).toMatchObject({
      hotelId: 11,
      roomId: 4,
      guestName: "Success Test",
      guestCount: 2,
      guestUserId: null,
      createdByUserId: (jwt.decode(adminToken) as { id: number }).id,
      nights: 3,
      totalPrice: 510,
    });
  });

  it("creates a booking when request data is valid (with guestUserId)", async () => {
    // First, create a guest user to get a valid guestUserId
    const guestUserResponse = await request(app).post("/guests").send({
      firstName: "Booking Test Guest",
      lastName: "User",
      email: "bookingtestguest@hotel.local",
      password: "securepassword123456",
    });

    const response = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Success Test with Guest",
      guestCount: 2,
      checkInDate: futureDate(12, 12),
      checkOutDate: futureDate(12, 15),
      guestUserId: guestUserResponse.body.userId,
    });
    expect(response.status).toBe(201);
    expect(response.body.message).toBe("Booking created successfully");
    expect(response.body.booking).toMatchObject({
      hotelId: 11,
      roomId: 4,
      guestName: "Success Test with Guest",
      guestCount: 2,
      guestUserId: guestUserResponse.body.userId,
      // The token payload key is "id", not "userId" - decode it to get the admin's ID for comparison.
      createdByUserId: (jwt.decode(adminToken) as { id: number }).id,
      nights: 3,
      totalPrice: 510,
    });

    // Clean up: delete the booking before the guest user, since bookings reference guest_user_id
    await pool.query("DELETE FROM bookings WHERE id = $1", [response.body.booking.bookingId]);
    const deleteResult = await pool.query("DELETE FROM users WHERE email = $1", ["bookingtestguest@hotel.local"]);
    expect(deleteResult.rowCount).toBe(1); // Ensure the guest user was deleted
  });
});

describe("PATCH /bookings/:bookingId", () => {
  
  it("returns 401 when no auth token is provided", async () => {
    const response = await request(app).patch("/bookings/1").send({
      guestName: "Updated Name",
    });
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      message: "Authentication token missing",
    });
  });

  it("returns 403 when a guest tries to update a booking via staff/admin routes", async () => {
    const createGuestResponse = await request(app).post("/guests").send({
      firstName: "Guest Test",
      lastName: "User",
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(createGuestResponse.status).toBe(201);

    // POST /guests doesn't return a token, so log in separately to get one.
    const loginResponse = await request(app).post("/login").send({
      email: "guest.test@hotel.local",
      password: "securepassword123456"
    });
    expect(loginResponse.status).toBe(200);
    guestToken = loginResponse.body.token;

    const response = await request(app).patch("/bookings/1").set(authHeaders(guestToken)).send({
      guestName: "Updated Name",
    });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      message: "Access denied",
    });
    // Clean up: delete the guest user after the test
    const deleteGuestResponse = await pool.query("DELETE FROM users WHERE email = $1", ["guest.test@hotel.local"]);
    expect(deleteGuestResponse.rowCount).toBe(1); // Ensure the guest user was deleted
  });

  it("returns 404 when booking does not exist", async () => {
    const response = await request(app).patch("/bookings/999").set(authHeaders(adminToken)).send({
      guestName: "Updated Name",
    });
    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Booking not found",
    });
  });

  it("updates a booking when request data is valid (without guestUserId)", async () => {
    const createResponse = await request(app).post("/bookings").set(authHeaders(staffToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Patch Test",
      guestCount: 2,
      checkInDate: futureDate(2, 1),
      checkOutDate: futureDate(2, 4),
    });
    expect(createResponse.status).toBe(201);

    const bookingId = createResponse.body.booking.bookingId;
    createdBookingIds.push(bookingId);

    const patchResponse = await request(app).patch(`/bookings/${bookingId}`).set(authHeaders(staffToken)).send({
      guestName: "Patch Test Updated",
      checkInDate: futureDate(2, 5),
      checkOutDate: futureDate(2, 8),
    });
    expect(patchResponse.status).toBe(200);
    expect(patchResponse.body.message).toBe("Booking updated successfully");
    expect(patchResponse.body.booking).toMatchObject({
      bookingId: bookingId,
      hotelId: 11,
      roomId: 4,
      guestName: "Patch Test Updated",
      guestUserId: null,
      createdByUserId: (jwt.decode(staffToken) as { id: number }).id,
      nights: 3,
      totalPrice: 510,
    });
  });

  it("updates a booking when request data is valid (with guestUserId)", async () => {
    // First, create a guest user to get a valid guestUserId
    const guestUserResponse = await request(app).post("/guests").send({
      firstName: "Patch Test Guest",
      lastName: "User",
      email: "patchtestguest@hotel.local",
      password: "securepassword123456",
    });
    expect(guestUserResponse.status).toBe(201);

    const createResponse = await request(app).post("/bookings").set(authHeaders(staffToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Patch Test with Guest",
      guestCount: 2,
      checkInDate: futureDate(2, 1),
      checkOutDate: futureDate(2, 4),
      guestUserId: guestUserResponse.body.userId,
    });
    expect(createResponse.status).toBe(201);

    const bookingId = createResponse.body.booking.bookingId;

    const patchResponse = await request(app).patch(`/bookings/${bookingId}`).set(authHeaders(staffToken)).send({
      guestName: "Patch Test Updated",
      checkInDate: futureDate(2, 5),
      checkOutDate: futureDate(2, 8),
    });
    expect(patchResponse.status).toBe(200);
    expect(patchResponse.body.message).toBe("Booking updated successfully");
    expect(patchResponse.body.booking).toMatchObject({
      bookingId: bookingId,
      hotelId: 11,
      roomId: 4,
      guestName: "Patch Test Updated",
      guestUserId: guestUserResponse.body.userId,
      createdByUserId: (jwt.decode(staffToken) as { id: number }).id,
      nights: 3,
      totalPrice: 510,
    });

    // Clean up: delete the booking before the guest user, since bookings reference guest_user_id
    await pool.query("DELETE FROM bookings WHERE id = $1", [bookingId]);
    const deleteResult = await pool.query("DELETE FROM users WHERE email = $1", ["patchtestguest@hotel.local"]);
    expect(deleteResult.rowCount).toBe(1); // Ensure the guest user was deleted
  });

  it("returns 400 when updated dates are invalid", async () => {
    const createResponse = await request(app).post("/bookings").set(authHeaders(staffToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Invalid Patch Test",
      guestCount: 2,
      checkInDate: futureDate(3, 1),
      checkOutDate: futureDate(3, 4),
    });
    expect(createResponse.status).toBe(201);

    const bookingId = createResponse.body.booking.bookingId;
    createdBookingIds.push(bookingId);

    const patchResponse = await request(app).patch(`/bookings/${bookingId}`).set(authHeaders(adminToken)).send({
      checkInDate: futureDate(3, 10),
      checkOutDate: futureDate(3, 5),
    });
    expect(patchResponse.status).toBe(400);
    expect(patchResponse.body).toEqual({
      success: false,
      message: "checkOutDate must be after checkInDate",
    });
  });

  it("returns 400 when guestCount is invalid", async () => {
    const createResponse = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 5, // This room has a capacity of 4
      guestName: "Invalid Guest Count Patch Test",
      guestCount: 2,
      checkInDate: futureDate(6, 1),
      checkOutDate: futureDate(6, 5),
    });
    expect(createResponse.status).toBe(201);

    const bookingId = createResponse.body.booking.bookingId;
    createdBookingIds.push(bookingId);

    const patchResponse = await request(app).patch(`/bookings/${bookingId}`).set(authHeaders(adminToken)).send({
      guestCount: -1, // Invalid guest count
    });
    expect(patchResponse.status).toBe(400);
    expect(patchResponse.body).toEqual({
      success: false,
      message: "guestCount must be an integer greater than 0",
    });
  });

  it("returns 400 when guestCount exceeds room capacity", async () => {
    const createResponse = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 5, // This room has a capacity of 4
      guestName: "Exceed Guest Count Patch Test",
      guestCount: 2,
      checkInDate: futureDate(5, 1),
      checkOutDate: futureDate(5, 5),
    });
    expect(createResponse.status).toBe(201);

    const bookingId = createResponse.body.booking.bookingId;
    createdBookingIds.push(bookingId);

    const patchResponse = await request(app).patch(`/bookings/${bookingId}`).set(authHeaders(adminToken)).send({
      guestCount: 15, // Exceeds room capacity
    });
    expect(patchResponse.status).toBe(400);
    expect(patchResponse.body).toEqual({
      success: false,
      message: "Guest count exceeds room capacity",
    });
  });

  it("returns 400 when updated dates overlap another booking", async () => {
    const createResponseA = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Overlap Patch Test",
      guestCount: 2,
      checkInDate: futureDate(4, 1),
      checkOutDate: futureDate(4, 5),
    });
    expect(createResponseA.status).toBe(201);

    const bookingIdA = createResponseA.body.booking.bookingId;
    createdBookingIds.push(bookingIdA);

    const createResponseB = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Overlap Patch Test 2",
      guestCount: 2,
      checkInDate: futureDate(4, 10),
      checkOutDate: futureDate(4, 15),
    });
    expect(createResponseB.status).toBe(201);

    const bookingIdB = createResponseB.body.booking.bookingId;
    createdBookingIds.push(bookingIdB);

    const patchResponse = await request(app).patch(`/bookings/${bookingIdB}`).set(authHeaders(adminToken)).send({
      checkInDate: futureDate(4, 3),
      checkOutDate: futureDate(4, 12),
    });

    expect(patchResponse.status).toBe(409);
    expect(patchResponse.body).toEqual({
      success: false,
      message: "Room is already booked for the selected dates",
    });
  });
});

describe("DELETE /bookings/:bookingId", () => {

  it("returns 401 when no auth token is provided", async () => {
    const response = await request(app).delete("/bookings/1");
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      message: "Authentication token missing",
    });
  });

  it("returns 403 when staff tries to delete a booking", async () => {
    const response = await request(app).delete("/bookings/1").set(authHeaders(staffToken));
    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      message: "Access denied",
    });
  });

  it("returns 404 when booking does not exist", async () => {
    const response = await request(app).delete("/bookings/999").set(authHeaders(adminToken));
    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Booking not found",
    });
  });

  it("deletes a booking when it exists", async () => {
    const createResponse = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Delete Test",
      guestCount: 2,
      checkInDate: futureDate(5, 1),
      checkOutDate: futureDate(5, 4),
    });
    expect(createResponse.status).toBe(201);

    const bookingId = createResponse.body.booking.bookingId;

    const deleteResponse = await request(app).delete(`/bookings/${bookingId}`).set(authHeaders(adminToken));
    expect(deleteResponse.status).toBe(200);
    expect(deleteResponse.body.message).toBe("Booking deleted successfully");
    expect(deleteResponse.body.booking.bookingId).toBe(bookingId);

    const checkResponse = await request(app).get(`/bookings/${bookingId}`).set(authHeaders(adminToken));
    expect(checkResponse.status).toBe(404);
    expect(checkResponse.body).toEqual({
      success: false,
      message: "Booking not found",
    });
  });

  it("returns 404 when trying to delete a booking that was already deleted", async () => {
    const createResponse = await request(app).post("/bookings").set(authHeaders(adminToken)).send({
      hotelId: 11,
      roomId: 4,
      guestName: "Delete Test 2",
      guestCount: 2,
      checkInDate: futureDate(6, 1),
      checkOutDate: futureDate(6, 4),
    });
    expect(createResponse.status).toBe(201);

    const bookingId = createResponse.body.booking.bookingId;

    const deleteResponse = await request(app).delete(`/bookings/${bookingId}`).set(authHeaders(adminToken));
    expect(deleteResponse.status).toBe(200);
    expect(deleteResponse.body.message).toBe("Booking deleted successfully");
    expect(deleteResponse.body.booking.bookingId).toBe(bookingId);

    const secondDeleteResponse = await request(app).delete(`/bookings/${bookingId}`).set(authHeaders(adminToken));
    expect(secondDeleteResponse.status).toBe(404);
    expect(secondDeleteResponse.body).toEqual({
      success: false,
      message: "Booking not found",
    });
  });
});

afterEach(async () => {
  for (const bookingId of createdBookingIds) {
    await pool.query("DELETE FROM bookings WHERE id = $1", [bookingId]);
  }

  createdBookingIds.length = 0;
});

afterAll(async () => {
  await pool.end();
});

