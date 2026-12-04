package com.routemate.controller;

import com.routemate.dto.MessageResponse;
import com.routemate.dto.TripRequest;
import com.routemate.dto.TripResponse;
import com.routemate.dto.TripSearchRequest;
import com.routemate.service.TripService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Trip endpoints: publish, edit, lifecycle status, delete, driver feed, corridor search. */
@RestController
@RequestMapping("/api/v1/trips")
public class TripController extends CurrentUserController {

    private final TripService tripService;

    public TripController(TripService tripService) {
        this.tripService = tripService;
    }

    public record TripsListResponse(List<TripResponse> trips) {
    }

    public record TripUpdatePayload(
            Integer availableSeats,
            Double availableBootKg,
            BigDecimal baseFare,
            Instant departureTime
    ) {
    }

    public record TripStatusPayload(String status) {
    }

    /** POST /api/v1/trips — publish a trip (DRIVER only). */
    @PostMapping
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<TripResponse> publishTrip(@RequestBody TripRequest request,
                                                    Authentication authentication) {
        return ResponseEntity.ok(tripService.publishTrip(request, currentUserId(authentication)));
    }

    /** PUT or POST /api/v1/trips/{tripId}/update — update seats, boot capacity, fare, or departure time. */
    @PutMapping("/{tripId}")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<TripResponse> updateTripPut(@PathVariable UUID tripId,
                                                      @RequestBody TripUpdatePayload payload,
                                                      Authentication authentication) {
        return doUpdateTrip(tripId, payload, authentication);
    }

    @PostMapping("/{tripId}/update")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<TripResponse> updateTripPost(@PathVariable UUID tripId,
                                                       @RequestBody TripUpdatePayload payload,
                                                       Authentication authentication) {
        return doUpdateTrip(tripId, payload, authentication);
    }

    private ResponseEntity<TripResponse> doUpdateTrip(UUID tripId,
                                                      TripUpdatePayload payload,
                                                      Authentication authentication) {
        TripResponse updated = tripService.updateTrip(
                tripId,
                payload.availableSeats(),
                payload.availableBootKg(),
                payload.baseFare(),
                payload.departureTime(),
                currentUserId(authentication)
        );
        return ResponseEntity.ok(updated);
    }

    /** PATCH or POST /api/v1/trips/{tripId}/status — Start, Complete, or Cancel a ride. */
    @RequestMapping(value = "/{tripId}/status", method = {RequestMethod.PATCH, RequestMethod.POST})
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<TripResponse> updateStatus(@PathVariable UUID tripId,
                                                     @RequestBody TripStatusPayload payload,
                                                     Authentication authentication) {
        TripResponse updated = tripService.updateTripStatus(
                tripId,
                payload.status(),
                currentUserId(authentication)
        );
        return ResponseEntity.ok(updated);
    }

    /** DELETE or POST /api/v1/trips/{tripId}/delete — Delete empty trip or cancel trip with bookings. */
    @DeleteMapping("/{tripId}")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<MessageResponse> deleteTripDelete(@PathVariable UUID tripId,
                                                            Authentication authentication) {
        tripService.deleteOrCancelTrip(tripId, currentUserId(authentication));
        return ResponseEntity.ok(new MessageResponse("Trip removed/cancelled."));
    }

    @PostMapping("/{tripId}/delete")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<MessageResponse> deleteTripPost(@PathVariable UUID tripId,
                                                          Authentication authentication) {
        tripService.deleteOrCancelTrip(tripId, currentUserId(authentication));
        return ResponseEntity.ok(new MessageResponse("Trip removed/cancelled."));
    }

    /** POST /api/v1/trips/search — corridor search (any authenticated user). */
    @PostMapping("/search")
    public ResponseEntity<TripsListResponse> search(@RequestBody TripSearchRequest request) {
        return ResponseEntity.ok(new TripsListResponse(tripService.search(request)));
    }

    /** GET /api/v1/trips/driver/{driverId} — the driver's trips (DRIVER, own feed only). */
    @GetMapping("/driver/{driverId}")
    @PreAuthorize("hasRole('DRIVER')")
    public ResponseEntity<TripsListResponse> driverTrips(@PathVariable UUID driverId,
                                                         Authentication authentication) {
        return ResponseEntity.ok(new TripsListResponse(
                tripService.getDriverTrips(driverId, currentUserId(authentication))));
    }
}
