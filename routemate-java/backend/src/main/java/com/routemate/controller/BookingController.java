package com.routemate.controller;

import com.routemate.dto.BookingRequest;
import com.routemate.dto.BookingResponse;
import com.routemate.dto.MessageResponse;
import com.routemate.dto.VerifyOtpRequest;
import com.routemate.service.BookingService;
import jakarta.validation.Valid;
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

/** Ride booking and seat/parcel management endpoints. */
@RestController
@RequestMapping("/api/v1/bookings")
public class BookingController extends CurrentUserController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    /** POST /api/v1/bookings — book seats or parcel on a trip. */
    @PostMapping
    public ResponseEntity<BookingResponse> bookRide(@Valid @RequestBody BookingRequest request,
                                                    Authentication authentication) {
        BookingResponse response = bookingService.createBooking(request, currentUserId(authentication));
        return ResponseEntity.ok(response);
    }

    /** GET /api/v1/bookings/me — passenger's own bookings. */
    @GetMapping("/me")
    public ResponseEntity<List<BookingResponse>> myBookings(Authentication authentication) {
        return ResponseEntity.ok(bookingService.getMyBookings(currentUserId(authentication)));
    }

    /** GET /api/v1/bookings/trip/{tripId} — driver views passengers/parcels booked on their trip. */
    @GetMapping("/trip/{tripId}")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity>> tripBookings(@PathVariable UUID tripId,
                                                                           Authentication authentication) {
        return ResponseEntity.ok(Map.of("bookings",
                bookingService.getTripBookings(tripId, currentUserId(authentication))));
    }

    /** POST /api/v1/bookings/{bookingId}/verify-otp — driver verifies 4-digit OTP. */
    @PostMapping("/{bookingId}/verify-otp")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<MessageResponse> verifyOtp(@PathVariable UUID bookingId,
                                                     @RequestBody VerifyOtpRequest request,
                                                     Authentication authentication) {
        bookingService.verifyOtp(bookingId, request.otpCode(), currentUserId(authentication));
        return ResponseEntity.ok(new MessageResponse("VERIFIED"));
    }

    /** PATCH /api/v1/bookings/{bookingId}/cancel — cancel booking & restore capacity. */
    @PatchMapping("/{bookingId}/cancel")
    public ResponseEntity<BookingResponse> cancelBooking(@PathVariable UUID bookingId,
                                                         Authentication authentication) {
        return ResponseEntity.ok(bookingService.cancelBooking(bookingId, currentUserId(authentication)));
    }
}
