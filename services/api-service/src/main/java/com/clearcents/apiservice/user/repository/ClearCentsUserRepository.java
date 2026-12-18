package com.clearcents.apiservice.user.repository;

import com.clearcents.apiservice.user.entity.ClearCentsUser;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ClearCentsUserRepository extends JpaRepository<ClearCentsUser, Long> {
    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    Optional<ClearCentsUser> findByEmail(String email);

    Optional<ClearCentsUser> findByUsername(String username);
}