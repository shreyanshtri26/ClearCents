package com.clearcents.workerservice.user.repository;

import com.clearcents.workerservice.user.entity.ClearCentsUser;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClearCentsUserRepository extends JpaRepository<ClearCentsUser, Long> {
}