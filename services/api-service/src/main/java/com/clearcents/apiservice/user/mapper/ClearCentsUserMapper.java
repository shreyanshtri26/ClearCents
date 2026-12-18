package com.clearcents.apiservice.user.mapper;

import com.clearcents.apiservice.auth.dto.RegisterRequest;
import com.clearcents.apiservice.user.entity.ClearCentsUser;
import com.clearcents.apiservice.user.dto.ClearCentsUserResponse;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
public class ClearCentsUserMapper {

    public ClearCentsUser toEntity(RegisterRequest request) {

        ClearCentsUser user = new ClearCentsUser();

        user.setUsername(request.getUsername());
        user.setEmail(request.getEmail());
        user.setCreatedAt(LocalDateTime.now());
        user.setCurrency(request.getCurrency());

        return user;
    }

    public ClearCentsUserResponse toResponse(ClearCentsUser user) {
        return new ClearCentsUserResponse(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getCurrency(),
                user.getRole(),
                user.getCreatedAt()
        );
    }
}