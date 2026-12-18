package com.clearcents.apiservice.user.service;

import com.clearcents.apiservice.auth.dto.ClearCentsUserProfileUpdateRequest;
import com.clearcents.apiservice.user.exception.EmailAlreadyExistsException;
import com.clearcents.apiservice.user.exception.ClearCentsUserNotFoundException;
import com.clearcents.apiservice.user.entity.ClearCentsUser;
import com.clearcents.apiservice.user.dto.ClearCentsUserResponse;
import com.clearcents.apiservice.user.dto.ClearCentsUserUpdateRequest;
import com.clearcents.apiservice.user.exception.UsernameAlreadyExistsException;
import com.clearcents.apiservice.user.mapper.ClearCentsUserMapper;
import com.clearcents.apiservice.user.repository.ClearCentsUserRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@Transactional(readOnly = true)
public class ClearCentsUserService {

    private final ClearCentsUserRepository repository;
    private final ClearCentsUserMapper mapper;

    public ClearCentsUserService(
            ClearCentsUserRepository repository,
            ClearCentsUserMapper mapper
    ) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @PreAuthorize("hasRole('ADMIN')")
    public List<ClearCentsUserResponse> getAllUsers() {
        return repository.findAll()
                .stream()
                .map(mapper::toResponse)
                .toList();
    }

    @PreAuthorize("hasRole('ADMIN')")
    public ClearCentsUserResponse getUserById(Long id) {

        ClearCentsUser user = repository.findById(id)
                .orElseThrow(() -> new ClearCentsUserNotFoundException(id));

        return mapper.toResponse(user);
    }

    public ClearCentsUserResponse getUserByUsername(String username) {
        ClearCentsUser user = repository.findByUsername(username)
                .orElseThrow(() ->
                        new ClearCentsUserNotFoundException(username)
                );

        return mapper.toResponse(user);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ClearCentsUserResponse updateUser(
            Long id,
            ClearCentsUserUpdateRequest request
    ) {
        ClearCentsUser user = repository.findById(id)
                .orElseThrow(() ->
                        new ClearCentsUserNotFoundException(id)
                );

        Optional<ClearCentsUser> optionalUser = repository.findByUsername(request.getUsername());
        if (optionalUser.isPresent() && !optionalUser.get().getId().equals(id)) {
            throw new UsernameAlreadyExistsException(request.getUsername());
        }

        user.setUsername(request.getUsername());
        user.setEmail(request.getEmail());

        return mapper.toResponse(user);
    }

    @Transactional
    public ClearCentsUserResponse updateCurrentUser(
            String currentUsername,
            ClearCentsUserProfileUpdateRequest request
    ) {
        ClearCentsUser user = repository.findByUsername(currentUsername)
                .orElseThrow(() ->
                        new ClearCentsUserNotFoundException(currentUsername)
                );

        repository.findByEmail(request.getEmail())
                .filter(existingUser ->
                        !existingUser.getId().equals(user.getId())
                )
                .ifPresent(existingUser -> {
                    throw new EmailAlreadyExistsException(
                            request.getEmail()
                    );
                });

        user.setEmail(request.getEmail());

        return mapper.toResponse(user);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public void deleteUser(Long id) {

        ClearCentsUser user = repository.findById(id)
                .orElseThrow(() ->
                        new ClearCentsUserNotFoundException(id)
                );

        repository.delete(user);
    }
}