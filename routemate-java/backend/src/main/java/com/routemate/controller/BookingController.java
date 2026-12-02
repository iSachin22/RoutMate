package com.routemate.controller;

import com.routemate.dto.BookingRequest;
import com.routemate.dto.BookingResponse;
import com.routemate.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Ride booking and seat management endpoints. */
@RestController
@RequestMapping("/api/v1/bookings")
public class BookingController extends CurrentUserController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    /** POST /api/v1/bookings — book seats on a trip. */
    @PostMapping
    public ResponseEntity<BookingResponse> bookRide(@Valid @RequestBody BookingRequest request,
                                                    Authentication authentication) {
        BookingResponse response = bookingService.createBooking(request, currentUserId(authentication));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /** GET /api/v1/bookings/me — passenger's own bookings. */
    @GetMapping("/me")
    public ResponseEntity>> myBookings(Authentication authentication) {
        return ResponseEntity.ok(Map.of("bookings",
                bookingService.getMyBookings(currentUserId(authentication))));
    }

    /** GET /api/v1/bookings/trip/{tripId} — driver views passengers booked on their trip. */
    @GetMapping("/trip/{tripId}")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity>> tripBookings(@PathVariable UUID tripId,
                                                                         Authentication authentication) {
        return ResponseEntity.ok(Map.of("bookings",
                bookingService.getTripBookings(tripId, currentUserId(authentication))));
    }

    /** PATCH /api/v1/bookings/{bookingId}/cancel — cancel booking & restore seats. */
    @PatchMapping("/{bookingId}/cancel")
    public ResponseEntity<BookingResponse> cancelBooking(@PathVariable UUID bookingId,
                                                         Authentication authentication) {
        return ResponseEntity.ok(
                bookingService.cancelBooking(bookingId, currentUserId(authentication)));
    }
}
