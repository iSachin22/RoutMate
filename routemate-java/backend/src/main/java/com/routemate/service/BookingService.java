package com.routemate.service;

import com.routemate.domain.Booking;
import com.routemate.domain.BookingStatus;
import com.routemate.domain.BookingType;
import com.routemate.domain.Trip;
import com.routemate.domain.TripStatus;
import com.routemate.domain.User;
import com.routemate.dto.BookingRequest;
import com.routemate.dto.BookingResponse;
import com.routemate.exception.ApiException;
import com.routemate.repository.BookingRepository;
import com.routemate.repository.TripRepository;
import com.routemate.repository.UserRepository;
import jakarta.persistence.OptimisticLockException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.util.List;
import java.util.UUID;

@Service
public class BookingService {

    private static final BigDecimal PARCEL_RATE_PER_KG = BigDecimal.valueOf(15);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final BookingRepository bookingRepository;
    private final TripRepository tripRepository;
    private final UserRepository userRepository;

    public BookingService(BookingRepository bookingRepository,
                          TripRepository tripRepository,
                          UserRepository userRepository) {
        this.bookingRepository = bookingRepository;
        this.tripRepository = tripRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public BookingResponse createBooking(BookingRequest request, UUID passengerId) {
        try {
            Trip trip = tripRepository.findById(request.tripId())
                    .orElseThrow(() -> ApiException.notFound("Trip not found"));

            User passenger = userRepository.findById(passengerId)
                    .orElseThrow(() -> ApiException.notFound("User not found"));

            if (trip.getDriver().getId().equals(passengerId)) {
                throw ApiException.badRequest("You cannot book on your own trip");
            }

            if (trip.getStatus() != TripStatus.SCHEDULED) {
                throw ApiException.badRequest("This trip is no longer accepting bookings");
            }

            BookingType type = request.resolvedType();
            int seatCount = request.resolvedSeats();
            double weightKg = request.resolvedParcelWeight();
            BigDecimal fare;

            if (type == BookingType.PARCEL) {
                if (weightKg <= 0) {
                    throw ApiException.badRequest("Parcel weight must be greater than 0 kg");
                }
                if (trip.getAvailableBootKg() < weightKg) {
                    throw ApiException.conflict("Only " + trip.getAvailableBootKg() + " kg of boot space remaining");
                }
                trip.setAvailableBootKg(trip.getAvailableBootKg() - weightKg);
                seatCount = 0;
                fare = trip.getBaseFare().add(PARCEL_RATE_PER_KG.multiply(BigDecimal.valueOf(weightKg)));
            } else {
                if (seatCount < 1) {
                    throw ApiException.badRequest("At least 1 seat must be booked");
                }
                if (trip.getAvailableSeats() < seatCount) {
                    throw ApiException.conflict("Only " + trip.getAvailableSeats() + " seat(s) remaining");
                }
                trip.setAvailableSeats(trip.getAvailableSeats() - seatCount);
                weightKg = 0.0;
                fare = trip.getBaseFare().multiply(BigDecimal.valueOf(seatCount));
            }

            tripRepository.save(trip);

            Booking booking = new Booking();
            booking.setTrip(trip);
            booking.setPassenger(passenger);
            booking.setBookingType(type);
            booking.setSeatsBooked(seatCount);
            booking.setParcelWeightKg(weightKg);
            booking.setTotalFare(fare);
            booking.setOtpCode(String.format("%04d", RANDOM.nextInt(10000)));
            booking.setStatus(BookingStatus.CONFIRMED);

            return BookingResponse.from(bookingRepository.save(booking));
        } catch (OptimisticLockException | ObjectOptimisticLockingFailureException ex) {
            throw ApiException.conflict("Capacity was just updated by someone else. Please try again.");
        }
    }

    @Transactional
    public void verifyOtp(UUID bookingId, String otpCode, UUID driverId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> ApiException.notFound("Booking not found"));

        if (!booking.getTrip().getDriver().getId().equals(driverId)) {
            throw ApiException.forbidden("You can only verify OTPs for your own trips");
        }

        if (booking.getStatus() == BookingStatus.COMPLETED) {
            return;
        }

        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw ApiException.badRequest("Only confirmed bookings can be verified");
        }

        if (otpCode == null || !otpCode.trim().equals(booking.getOtpCode())) {
            throw ApiException.badRequest("Invalid 4-digit OTP code");
        }

        booking.setStatus(BookingStatus.COMPLETED);
        bookingRepository.save(booking);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getMyBookings(UUID passengerId) {
        return bookingRepository.findByPassengerIdOrderByBookedAtDesc(passengerId)
                .stream()
                .map(BookingResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getTripBookings(UUID tripId, UUID driverId) {
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> ApiException.notFound("Trip not found"));

        if (!trip.getDriver().getId().equals(driverId)) {
            throw ApiException.forbidden("You can only view bookings for your own trips");
        }

        return bookingRepository.findByTripIdOrderByBookedAtDesc(tripId)
                .stream()
                .map(BookingResponse::from)
                .toList();
    }

    @Transactional
    public BookingResponse cancelBooking(UUID bookingId, UUID userId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> ApiException.notFound("Booking not found"));

        boolean isPassenger = booking.getPassenger().getId().equals(userId);
        boolean isDriver = booking.getTrip().getDriver().getId().equals(userId);

        if (!isPassenger && !isDriver) {
            throw ApiException.forbidden("Not authorized to cancel this booking");
        }

        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw ApiException.badRequest("Only confirmed bookings can be cancelled");
        }

        Trip trip = booking.getTrip();
        if (booking.getBookingType() == BookingType.PARCEL) {
            trip.setAvailableBootKg(trip.getAvailableBootKg() + booking.getParcelWeightKg());
        } else {
            trip.setAvailableSeats(trip.getAvailableSeats() + booking.getSeatsBooked());
        }
        tripRepository.save(trip);

        booking.setStatus(BookingStatus.CANCELLED);
        return BookingResponse.from(bookingRepository.save(booking));
    }
}
