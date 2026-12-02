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
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/bookings")
public class BookingController extends CurrentUserController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    public record TripBookingsResponse(List<BookingResponse> bookings) {
    }

    @PostMapping
    public ResponseEntity<BookingResponse> bookRide(@Valid @RequestBody BookingRequest request,
                                                    Authentication authentication) {
        BookingResponse response = bookingService.createBooking(request, currentUserId(authentication));
        return ResponseEntity.ok(response);
    }

    @GetMapping("/me")
    public ResponseEntity<List<BookingResponse>> myBookings(Authentication authentication) {
        return ResponseEntity.ok(bookingService.getMyBookings(currentUserId(authentication)));
    }

    @GetMapping("/trip/{tripId}")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<TripBookingsResponse> tripBookings(@PathVariable UUID tripId,
                                                             Authentication authentication) {
        List<BookingResponse> list = bookingService.getTripBookings(tripId, currentUserId(authentication));
        return ResponseEntity.ok(new TripBookingsResponse(list));
    }

    @PostMapping("/{bookingId}/verify-otp")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<MessageResponse> verifyOtp(@PathVariable UUID bookingId,
                                                     @RequestBody VerifyOtpRequest request,
                                                     Authentication authentication) {
        bookingService.verifyOtp(bookingId, request.otpCode(), currentUserId(authentication));
        return ResponseEntity.ok(new MessageResponse("VERIFIED"));
    }

    @PatchMapping("/{bookingId}/cancel")
    public ResponseEntity<BookingResponse> cancelBooking(@PathVariable UUID bookingId,
                                                         Authentication authentication) {
        return ResponseEntity.ok(bookingService.cancelBooking(bookingId, currentUserId(authentication)));
    }
}
