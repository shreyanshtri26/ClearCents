package com.clearcents.apiservice.user.dto;

import com.clearcents.apiservice.user.entity.Role;
import com.clearcents.apiservice.user.entity.SupportedCurrency;
import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@AllArgsConstructor
public class ClearCentsUserResponse {

    private Long id;

    private String username;

    private String email;

    private SupportedCurrency currency;

    private Role role;

    private LocalDateTime createdAt;
}