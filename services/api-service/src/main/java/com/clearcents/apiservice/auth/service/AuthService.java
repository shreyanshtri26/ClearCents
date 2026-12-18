package com.clearcents.apiservice.auth.service;

import com.clearcents.apiservice.auth.dto.AuthResponse;
import com.clearcents.apiservice.auth.dto.LoginRequest;
import com.clearcents.apiservice.auth.dto.RegisterRequest;
import com.clearcents.apiservice.auth.refresh.dto.RefreshTokenCreationResult;
import com.clearcents.apiservice.auth.refresh.dto.RefreshTokenRequest;
import com.clearcents.apiservice.auth.refresh.dto.RefreshTokenRotationResult;
import com.clearcents.apiservice.auth.refresh.service.RefreshTokenService;
import com.clearcents.apiservice.auth.security.JwtService;
import com.clearcents.apiservice.user.entity.ClearCentsUser;
import com.clearcents.apiservice.user.entity.Role;
import com.clearcents.apiservice.user.exception.EmailAlreadyExistsException;
import com.clearcents.apiservice.user.exception.UsernameAlreadyExistsException;
import com.clearcents.apiservice.user.mapper.ClearCentsUserMapper;
import com.clearcents.apiservice.user.repository.ClearCentsUserRepository;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
public class AuthService {

    private final ClearCentsUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ClearCentsUserMapper mapper;
    private final AuthenticationManager authenticationManager;
    public final JwtService jwtService;
    public final RefreshTokenService refreshTokenService;

    public AuthService(
            ClearCentsUserRepository userRepository,
            PasswordEncoder passwordEncoder,
            ClearCentsUserMapper mapper,
            AuthenticationManager authenticationManager,
            JwtService jwtService,
            RefreshTokenService refreshTokenService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.mapper = mapper;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
    }


    @Transactional
    public void register(RegisterRequest request) {
        if (userRepository.existsByUsername(request.getUsername())) {
            throw new UsernameAlreadyExistsException(request.getUsername());
        }

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new EmailAlreadyExistsException(request.getEmail());
        }

        ClearCentsUser user = mapper.toEntity(request);
        user.setRole(Role.USER);
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));

        try {
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            if (isUsernameUniqueViolation(exception)) {
                throw new UsernameAlreadyExistsException(request.getUsername());
            }

            if (isEmailUniqueViolation(exception)) {
                throw new EmailAlreadyExistsException(request.getEmail());
            }

            throw exception;
        }
    }

    private boolean isUsernameUniqueViolation(Throwable exception) {
        return isUniqueViolationFor(exception, "username");
    }

    private boolean isEmailUniqueViolation(Throwable exception) {
        return isUniqueViolationFor(exception, "email");
    }

    private boolean isUniqueViolationFor(Throwable exception, String fieldName) {
        String constraintName = findConstraintName(exception);

        if (constraintName != null && constraintName.toLowerCase(Locale.ROOT).contains(fieldName)) {
            return true;
        }

        Throwable rootCause = findRootCause(exception);
        String rootMessage = rootCause.getMessage();

        if (rootMessage == null) {
            return false;
        }

        String normalizedMessage = rootMessage.toLowerCase(Locale.ROOT);

        return normalizedMessage.contains("duplicate key")
                && normalizedMessage.contains("key (")
                && normalizedMessage.contains(fieldName)
                && normalizedMessage.contains("already exists");
    }

    private String findConstraintName(Throwable exception) {
        Throwable current = exception;

        while (current != null) {
            if (current instanceof ConstraintViolationException constraintViolationException) {
                return constraintViolationException.getConstraintName();
            }

            current = current.getCause();
        }

        return null;
    }

    private Throwable findRootCause(Throwable exception) {
        Throwable current = exception;

        while (current.getCause() != null) {
            current = current.getCause();
        }

        return current;
    }

    public AuthResponse login(LoginRequest request) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.getUsername(),
                        request.getPassword()
                )
        );

        String username = authentication.getName();

        ClearCentsUser user = userRepository
                .findByUsername(username)
                .orElseThrow(() ->
                        new UsernameNotFoundException(username)
                );

        String accessToken = jwtService.generateToken(user.getId(), user.getUsername(), user.getRole());

        RefreshTokenCreationResult refreshToken = refreshTokenService.createRefreshToken(user);

        return new AuthResponse(accessToken, refreshToken.getToken(), "Bearer", jwtService.getExpiration(),
                refreshToken.getExpiresAt()
        );
    }

    public AuthResponse refresh(RefreshTokenRequest request) {
        RefreshTokenRotationResult rotationResult = refreshTokenService.rotateRefreshToken(request.getRefreshToken());

        String accessToken = jwtService.generateToken(rotationResult.getUserId(), rotationResult.getUsername(), rotationResult.getRole());

        return new AuthResponse(
                accessToken,
                rotationResult.getToken(),
                "Bearer",
                jwtService.getExpiration(),
                rotationResult.getExpiresAt()
        );
    }

    public void logout(RefreshTokenRequest request) {
        refreshTokenService.revokeRefreshToken(request.getRefreshToken());
    }
}